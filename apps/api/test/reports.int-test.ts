import type { NestExpressApplication } from "@nestjs/platform-express";
import {
  auditEvents,
  commodities,
  createDatabase,
  organisations,
} from "@prudent/db";
import { testDatabaseUrl } from "@prudent/db/testing";
import { and, eq } from "drizzle-orm";
import { createHash } from "node:crypto";
import request from "supertest";
import type { App } from "supertest/types";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { signIn, startTestApp, WEB_ORIGIN } from "./test-app";

let app: NestExpressApplication;
let server: App;
const database = createDatabase(testDatabaseUrl());
const cookies: Record<string, string> = {};
const ids: Record<string, string> = {};

const PEOPLE = {
  analyst: "analyst@prudent.example",
  verifier: "verifier@prudent.example",
  secondVerifier: "second.verifier@prudent.example",
  investorA: "investor.a@capital.example",
  investorB: "investor.b@capital.example",
  alpha: "alpha@commodities.example",
} as const;
type Person = keyof typeof PEOPLE;

async function idOf(rows: Promise<{ id: string }[]>): Promise<string> {
  const [row] = await rows;
  if (!row) throw new Error("Seed row missing");
  return row.id;
}

beforeAll(async () => {
  app = await startTestApp();
  server = app.getHttpServer();
  for (const [name, email] of Object.entries(PEOPLE)) {
    cookies[name] = await signIn(server, email);
  }
  for (const name of ["Investor A", "Investor B", "Alpha Commodities"]) {
    ids[name] = await idOf(
      database.db
        .select({ id: organisations.id })
        .from(organisations)
        .where(eq(organisations.name, name)),
    );
  }
  ids.sesame = await idOf(
    database.db
      .select({ id: commodities.id })
      .from(commodities)
      .where(eq(commodities.slug, "sesame")),
  );
});

afterAll(async () => {
  await app.close();
  await database.pool.end();
});

function call(
  who: Person,
  method: "get" | "post" | "patch" | "delete",
  path: string,
  body?: object,
) {
  const pending = request(server)
    [method](`/api${path}`)
    .set("origin", WEB_ORIGIN)
    .set("cookie", cookies[who] ?? "");
  return body ? pending.send(body) : pending;
}

interface Created {
  id: string;
  milestones: { id: string; title: string }[];
}

/** Alpha's sesame: 100 tonnes planned, a 10% threshold, due dates ahead. */
async function newTransaction(
  investors: readonly string[] = ["Investor A", "Investor B"],
): Promise<Created> {
  const response = await call("analyst", "post", "/transactions", {
    investeeId: ids["Alpha Commodities"],
    commodityId: ids.sesame,
    title: `Alpha sesame ${Math.random().toString(36).slice(2, 8)}`,
    activity: "Buy sesame around Kano, store it and sell to exporters.",
    location: "Kano",
    plannedVolumeKg: 100_000,
    procurementPriceKoboPerTonne: null,
    projectedSalePriceKoboPerTonne: null,
    shortfallThresholdBps: 1_000,
    startsOn: "2026-10-01",
    endsOn: "2027-12-31",
    investments: investors.map((name, index) => ({
      investorId: ids[name],
      principalKobo: (index === 0 ? 100 : 30) * 1_000_000 * 100,
      principalDueOn: "2027-12-31",
      contractStartsOn: "2026-10-01",
      contractEndsOn: "2027-12-31",
    })),
    milestones: [
      { title: "50 tonnes in store", dueOn: "2027-06-30" },
      { title: "All sesame sold", dueOn: "2027-11-30" },
    ],
  });
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return response.body;
}

function reportBody(procuredVolumeKg: number, extra: object = {}) {
  return {
    title: "December visit",
    visitedOn: "2026-12-20",
    findings: "Stock counted in the Kano warehouse.",
    procuredVolumeKg,
    soldVolumeKg: 0,
    milestones: [],
    ...extra,
  };
}

async function writeReport(
  transactionId: string,
  procuredVolumeKg: number,
  author: Person = "analyst",
  extra: object = {},
): Promise<string> {
  const response = await call(
    author,
    "post",
    `/transactions/${transactionId}/reports`,
    reportBody(procuredVolumeKg, extra),
  );
  expect(response.status).toBe(201);
  return (response.body as { id: string }).id;
}

async function step(
  who: Person,
  reportId: string,
  action: string,
  body?: object,
) {
  const response = await call(
    who,
    "post",
    `/reports/${reportId}/${action}`,
    body,
  );
  expect(response.status, JSON.stringify(response.body)).toBe(201);
}

/** Written by the analyst, verified by the verifier, published by the second. */
async function publishReport(
  transactionId: string,
  procuredVolumeKg: number,
  extra: object = {},
): Promise<string> {
  const reportId = await writeReport(
    transactionId,
    procuredVolumeKg,
    "analyst",
    extra,
  );
  await step("analyst", reportId, "submit");
  await step("verifier", reportId, "verify");
  await step("secondVerifier", reportId, "publish");
  return reportId;
}

async function amendAndPublish(reportId: string, changes: object) {
  await step("analyst", reportId, "amendments", {
    reason: "Recounted the stock",
  });
  const edited = await call(
    "analyst",
    "patch",
    `/reports/${reportId}/draft`,
    changes,
  );
  expect(edited.status).toBe(200);
  await step("analyst", reportId, "submit");
  await step("verifier", reportId, "verify");
  await step("secondVerifier", reportId, "publish");
}

interface Monitoring {
  procuredVolumeKg: number | null;
  currentReport: { id: string } | null;
}

async function monitoring(transactionId: string, who: Person = "analyst") {
  const response = await call(who, "get", `/transactions/${transactionId}`);
  return response.body as {
    monitoring: Monitoring;
    milestones: { title: string; state: string; completedOn: string | null }[];
  };
}

interface Alert {
  status: string;
  severity: string;
  figures: Record<string, unknown>;
}

async function alerts(transactionId: string, who: Person = "analyst") {
  const response = await call(
    who,
    "get",
    `/transactions/${transactionId}/alerts`,
  );
  expect(response.status).toBe(200);
  return response.body as Alert[];
}

describe("who may move a report", () => {
  it("refuses an author who verifies or publishes their own version, even as a verifier", async () => {
    const { id } = await newTransaction();
    const reportId = await writeReport(id, 90_000, "verifier");
    await step("verifier", reportId, "submit");

    const ownVerify = await call(
      "verifier",
      "post",
      `/reports/${reportId}/verify`,
    );
    expect(ownVerify.status).toBe(403);
    expect(ownVerify.body.message).toBe(
      "You wrote this version, so another verifier must verify it.",
    );

    await step("secondVerifier", reportId, "verify");
    const ownPublish = await call(
      "verifier",
      "post",
      `/reports/${reportId}/publish`,
    );
    expect(ownPublish.status).toBe(403);
    expect(ownPublish.body.message).toBe(
      "You wrote this version, so another verifier must publish it.",
    );
    await step("secondVerifier", reportId, "publish");
  });

  it("refuses an analyst who tries to verify", async () => {
    const { id } = await newTransaction();
    const reportId = await writeReport(id, 90_000, "verifier");
    await step("verifier", reportId, "submit");
    const response = await call(
      "analyst",
      "post",
      `/reports/${reportId}/verify`,
    );
    expect(response.status).toBe(403);
    expect(response.body.message).toBe(
      "Only a Prudent verifier can verify a report.",
    );
  });

  it("lets only the author change a draft, and says who can", async () => {
    const { id } = await newTransaction();
    const reportId = await writeReport(id, 90_000);
    const response = await call(
      "verifier",
      "patch",
      `/reports/${reportId}/draft`,
      {
        findings: "Rewritten by someone else",
      },
    );
    expect(response.status).toBe(403);
    expect(response.body.message).toMatch(
      /^Only .+, who wrote this version, can change or submit it\.$/,
    );
    const asInvestee = await call(
      "alpha",
      "post",
      `/transactions/${id}/reports`,
      reportBody(1),
    );
    expect(asInvestee.status).toBe(403);
  });

  it("refuses a visit in the future, a completion after the visit and another transaction's milestone", async () => {
    const { id } = await newTransaction();
    const other = await newTransaction();
    const response = await call(
      "analyst",
      "post",
      `/transactions/${id}/reports`,
      reportBody(1, {
        visitedOn: "2099-01-01",
        milestones: [
          { milestoneId: other.milestones[0]?.id, completedOn: "2099-01-02" },
        ],
      }),
    );
    expect(response.status).toBe(400);
    expect(response.body.fields).toEqual([
      { path: "visitedOn", message: "The visit date cannot be in the future." },
      {
        path: "milestones.0.completedOn",
        message: "A completion date cannot be after the visit.",
      },
      {
        path: "milestones.0.milestoneId",
        message: "This milestone belongs to another transaction.",
      },
    ]);
  });
});

describe("what publishing changes", () => {
  it("changes no figure, and stays invisible to the investor and investee, until published", async () => {
    const { id } = await newTransaction();
    const reportId = await writeReport(id, 80_000);
    const unseen = async () => {
      expect((await monitoring(id)).monitoring.procuredVolumeKg).toBeNull();
      expect(await alerts(id)).toEqual([]);
      for (const who of ["investorA", "alpha"] as const) {
        const list = await call(who, "get", `/transactions/${id}/reports`);
        expect(list.body).toEqual([]);
        const read = await call(who, "get", `/reports/${reportId}`);
        expect(read.status).toBe(404);
        expect(read.body.message).toBe("Report not found.");
      }
    };
    await unseen();
    await step("analyst", reportId, "submit");
    await unseen();
    await step("verifier", reportId, "verify");
    await unseen();
  });

  it("opens one shortfall alert when Alpha is published at 80 of 100 tonnes", async () => {
    const { id } = await newTransaction();
    await publishReport(id, 80_000);
    const open = await alerts(id, "investorA");
    expect(open).toEqual([
      expect.objectContaining({
        status: "open",
        severity: "critical",
        figures: {
          kind: "procurement_shortfall",
          plannedVolumeKg: 100_000,
          procuredVolumeKg: 80_000,
          thresholdBps: 1_000,
          shortfallBps: 2_000,
        },
      }),
    ]);
    const audited = await database.db
      .select({ actorId: auditEvents.actorId })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.transactionId, id),
          eq(auditEvents.action, "risk_alert.opened"),
        ),
      );
    expect(audited).toEqual([{ actorId: null }]);
  });

  it("does not open a second alert on publishing again, and resolves it at 95 tonnes", async () => {
    const { id } = await newTransaction();
    const reportId = await publishReport(id, 80_000);
    await amendAndPublish(reportId, { procuredVolumeKg: 85_000 });
    const stillOpen = await alerts(id);
    expect(stillOpen).toHaveLength(1);
    expect(stillOpen[0]).toMatchObject({
      status: "open",
      severity: "warning",
      figures: { procuredVolumeKg: 85_000 },
    });

    await amendAndPublish(reportId, { procuredVolumeKg: 95_000 });
    const after = await alerts(id);
    expect(after).toHaveLength(1);
    expect(after[0]?.status).toBe("resolved");
  });

  it("keeps the figures of the newer visit when an older visit is published later", async () => {
    const { id } = await newTransaction();
    const december = await publishReport(id, 80_000);
    await publishReport(id, 50_000, {
      title: "Early December visit",
      visitedOn: "2026-12-01",
    });
    const { monitoring: figures } = await monitoring(id);
    expect(figures.procuredVolumeKg).toBe(80_000);
    expect(figures.currentReport?.id).toBe(december);
  });

  it("keeps the old version readable while an amendment removes a wrong milestone", async () => {
    const { id, milestones } = await newTransaction();
    const wrong = milestones[0];
    if (!wrong) throw new Error("No milestone");
    const reportId = await publishReport(id, 95_000, {
      milestones: [{ milestoneId: wrong.id, completedOn: "2026-12-15" }],
    });
    expect((await monitoring(id)).milestones[0]).toMatchObject({
      state: "completed",
    });

    await step("analyst", reportId, "amendments", {
      reason: "Milestone was not met",
    });
    await call("analyst", "patch", `/reports/${reportId}/draft`, {
      milestones: [],
    });
    const duringAmendment = await call(
      "investorA",
      "get",
      `/reports/${reportId}`,
    );
    expect(
      duringAmendment.body.versions.map((v: { version: number }) => v.version),
    ).toEqual([1]);
    expect((await monitoring(id)).milestones[0]).toMatchObject({
      state: "completed",
    });

    await step("analyst", reportId, "submit");
    await step("verifier", reportId, "verify");
    await step("secondVerifier", reportId, "publish");
    expect((await monitoring(id)).milestones[0]).toMatchObject({
      state: "upcoming",
      completedOn: null,
    });
    const history = await call("investorA", "get", `/reports/${reportId}`);
    expect(
      history.body.versions.map(
        (v: { version: number; status: string; milestones: unknown[] }) => [
          v.version,
          v.status,
          v.milestones.length,
        ],
      ),
    ).toEqual([
      [2, "published", 0],
      [1, "superseded", 1],
    ]);
  });

  it("never lets a change to the terms and a publication at the same moment both pass", async () => {
    const { id } = await newTransaction();
    const reportId = await writeReport(id, 90_000);
    await step("analyst", reportId, "submit");
    await step("verifier", reportId, "verify");
    const [edit, publication] = await Promise.all([
      call("analyst", "patch", `/transactions/${id}`, {
        plannedVolumeKg: 120_000,
      }),
      call("secondVerifier", "post", `/reports/${reportId}/publish`),
    ]);
    // Whichever takes the lock first wins; the other is refused, not queued.
    const outcomes = [edit.status === 200, publication.status === 201];
    expect(outcomes.filter(Boolean)).toHaveLength(1);
    expect([edit.status, publication.status]).toContain(409);
  });

  it("answers 409 when a milestone named in a draft report is removed", async () => {
    const { id, milestones } = await newTransaction();
    const [first, second] = milestones;
    if (!first || !second) throw new Error("No milestones");
    await writeReport(id, 10_000, "analyst", {
      milestones: [{ milestoneId: first.id, completedOn: "2026-12-10" }],
    });
    const response = await call("analyst", "patch", `/transactions/${id}`, {
      milestones: [{ id: second.id, title: second.title, dueOn: "2027-11-30" }],
    });
    expect(response.status).toBe(409);
    expect(response.body.message).toBe(
      `A draft report marks "${first.title}" complete, so it cannot be removed. Take it out of that report first.`,
    );
  });

  it("previews exactly what publishing then does", async () => {
    const { id } = await newTransaction();
    const reportId = await writeReport(id, 80_000);
    await step("analyst", reportId, "submit");
    await step("verifier", reportId, "verify");

    const preview = await call(
      "secondVerifier",
      "get",
      `/reports/${reportId}/preview`,
    );
    expect(preview.status).toBe(200);
    expect(preview.body.before.figures.procuredVolumeKg).toBeNull();
    expect(preview.body.before.alerts).toEqual([]);
    const analystPreview = await call(
      "analyst",
      "get",
      `/reports/${reportId}/preview`,
    );
    expect(analystPreview.status).toBe(403);

    await step("secondVerifier", reportId, "publish");
    const after = await monitoring(id);
    expect(preview.body.after.figures).toEqual(after.monitoring);
    expect(preview.body.after.milestones).toEqual(after.milestones);
    const open = (await alerts(id)).filter((alert) => alert.status === "open");
    expect(preview.body.after.alerts).toEqual(
      open.map(({ severity, figures }) => ({ severity, figures })),
    );
  });
});

describe("evidence", () => {
  const pdf = Buffer.from(
    "%PDF-1.7\nFictional warehouse receipt for tests.\n%%EOF\n",
  );

  async function upload(reportId: string, bytes: Buffer, name: string) {
    return request(server)
      .post(`/api/reports/${reportId}/evidence`)
      .set("origin", WEB_ORIGIN)
      .set("cookie", cookies.analyst ?? "")
      .attach("file", bytes, {
        filename: name,
        contentType: "application/pdf",
      });
  }

  it("refuses a text file renamed to .pdf", async () => {
    const { id } = await newTransaction();
    const reportId = await writeReport(id, 90_000);
    const response = await upload(
      reportId,
      Buffer.from("just some text"),
      "receipt.pdf",
    );
    expect(response.status).toBe(400);
    expect(response.body.fields).toEqual([
      { path: "file", message: "Upload a PDF, JPEG, PNG or WebP file." },
    ]);
  });

  it("refuses a file over 4 MB", async () => {
    const { id } = await newTransaction();
    const reportId = await writeReport(id, 90_000);
    const big = Buffer.concat([pdf, Buffer.alloc(4 * 1024 * 1024)]);
    const response = await upload(reportId, big, "big.pdf");
    expect(response.status).toBe(400);
    expect(response.body.fields).toEqual([
      { path: "file", message: "Choose a file of 4 MB or less." },
    ]);
  });

  it("serves a file only to those who may see the report", async () => {
    const { id } = await newTransaction(["Investor B"]);
    const reportId = await writeReport(id, 90_000);
    const uploaded = await upload(reportId, pdf, "receipt.pdf");
    expect(uploaded.status).toBe(201);
    const [file] = uploaded.body.versions[0].evidence;
    expect(file).toMatchObject({
      fileName: "receipt.pdf",
      contentType: "application/pdf",
      sizeBytes: pdf.length,
      sha256: createHash("sha256").update(pdf).digest("hex"),
    });

    const beforePublishing = await call(
      "investorB",
      "get",
      `/evidence/${file.id}/file`,
    );
    expect(beforePublishing.status).toBe(404);

    await step("analyst", reportId, "submit");
    await step("verifier", reportId, "verify");
    await step("secondVerifier", reportId, "publish");

    const other = await call("investorA", "get", `/evidence/${file.id}/file`);
    expect(other.status).toBe(404);
    const own = await call(
      "investorB",
      "get",
      `/evidence/${file.id}/file`,
    ).buffer(true);
    expect(own.status).toBe(200);
    expect(own.headers["content-disposition"]).toBe(
      `attachment; filename="receipt.pdf"; filename*=UTF-8''receipt.pdf`,
    );
    expect(own.headers["x-content-type-options"]).toBe("nosniff");
    expect(own.headers["cache-control"]).toBe("private, no-store");
    expect(Buffer.from(own.body as Buffer).equals(pdf)).toBe(true);
  });

  it("an investor cannot view evidence from a draft or another investor's deal", async () => {
    const { id } = await newTransaction(["Investor B"]);
    const reportId = await writeReport(id, 90_000);
    const uploaded = await upload(reportId, pdf, "receipt.pdf");
    const fileId: string = uploaded.body.versions[0].evidence[0].id;

    const draft = await call("investorB", "get", `/evidence/${fileId}/view`);
    expect(draft.status).toBe(404);
    const author = await call("analyst", "get", `/evidence/${fileId}/view`);
    expect(author.status).toBe(200);

    await step("analyst", reportId, "submit");
    await step("verifier", reportId, "verify");
    await step("secondVerifier", reportId, "publish");

    const other = await call("investorA", "get", `/evidence/${fileId}/view`);
    expect(other.status).toBe(404);
    const own = await call(
      "investorB",
      "get",
      `/evidence/${fileId}/view`,
    ).buffer(true);
    expect(own.status).toBe(200);
    expect(own.headers["content-type"]).toBe("application/pdf");
    expect(own.headers["content-disposition"]).toBe(
      `inline; filename="receipt.pdf"; filename*=UTF-8''receipt.pdf`,
    );
    expect(own.headers["x-content-type-options"]).toBe("nosniff");
    expect(Buffer.from(own.body as Buffer).equals(pdf)).toBe(true);
  });

  it("keeps a file an amendment shares when the amendment removes it", async () => {
    const { id } = await newTransaction();
    const reportId = await writeReport(id, 90_000);
    const uploaded = await upload(reportId, pdf, "receipt.pdf");
    const fileId = uploaded.body.versions[0].evidence[0].id;
    await step("analyst", reportId, "submit");
    await step("verifier", reportId, "verify");
    await step("secondVerifier", reportId, "publish");

    const amended = await call(
      "analyst",
      "post",
      `/reports/${reportId}/amendments`,
      {
        reason: "Wrong receipt attached",
      },
    );
    const copy = amended.body.versions[0].evidence[0].id;
    const removed = await call(
      "analyst",
      "delete",
      `/reports/${reportId}/evidence/${copy}`,
    );
    expect(removed.status).toBe(200);
    expect(removed.body.versions[0].evidence).toEqual([]);
    const original = await call("analyst", "get", `/evidence/${fileId}/file`);
    expect(original.status).toBe(200);
  });
});

describe("report history", () => {
  const NOTE = "Recount the bags in the second store";

  it("an investor never receives a sent-back note or a round number", async () => {
    const { id } = await newTransaction(["Investor A"]);
    const reportId = await writeReport(id, 90_000);
    await step("analyst", reportId, "submit");
    await step("verifier", reportId, "send-back", { note: NOTE });
    await step("analyst", reportId, "submit");

    const checking = await call("analyst", "get", `/reports/${reportId}`);
    expect(checking.body.round).toBe(2);
    expect(
      checking.body.history.map(
        (event: { kind: string; round: number | null }) => [
          event.kind,
          event.round,
        ],
      ),
    ).toEqual([
      ["created", null],
      ["submitted", 1],
      ["sent_back", 1],
      ["resubmitted", 2],
    ]);
    expect(checking.body.history[2]).toMatchObject({
      note: NOTE,
      by: { name: expect.any(String) },
    });

    await step("verifier", reportId, "verify");
    await step("secondVerifier", reportId, "publish");

    for (const outsider of ["investorA", "alpha"] as const) {
      const seen = await call(outsider, "get", `/reports/${reportId}`);
      expect(seen.status).toBe(200);
      expect(JSON.stringify(seen.body)).not.toContain(NOTE);
      expect(seen.body.round).toBeNull();
      expect(
        seen.body.history.map((event: { kind: string }) => event.kind),
      ).toEqual(["created", "verified", "published"]);
      expect(
        seen.body.history.every(
          (event: { round: number | null }) => event.round === null,
        ),
      ).toBe(true);
      expect(seen.body.versions[0].returnNote).toBeNull();
    }
  });
});
