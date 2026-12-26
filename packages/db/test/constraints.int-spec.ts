import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import {
  auditEvents,
  evidence,
  monitoringReports,
  recommendations,
  repayments,
  reportMilestones,
  reportVersions,
  riskAlerts,
  transactions,
  user,
} from "../src/schema/index.js";
import {
  inRolledBackTransaction,
  openTestPool,
  refusal,
  testDatabaseUrl,
} from "../src/testing.js";
import {
  alphaShortfall,
  ANALYST_ID,
  draftVersion,
  millionNaira,
  publishedVersion,
  recordRepayment,
  seedAlpha,
  VERIFIER_ID,
  warehousePhoto,
} from "./fixtures.js";

const pool = openTestPool();
afterAll(() => pool.end());

const rolledBack = (
  name: string,
  body: Parameters<typeof inRolledBackTransaction>[1],
) => it(name, () => inRolledBackTransaction(pool, body));

describe("test database guard", () => {
  it("refuses any database other than prudent_test", () => {
    const original = process.env.TEST_DATABASE_URL;
    process.env.TEST_DATABASE_URL =
      "postgres://postgres:postgres@localhost:5433/prudent";
    try {
      expect(() => testDatabaseUrl()).toThrow(
        'Refusing to run database tests against "prudent"',
      );
    } finally {
      process.env.TEST_DATABASE_URL = original;
    }
  });
});

describe("repayments ledger", () => {
  rolledBack(
    "refuses to change, delete or truncate a repayment",
    async (db) => {
      const { investment } = await seedAlpha(db);
      const repayment = await recordRepayment(
        db,
        investment.id,
        millionNaira(20),
      );

      const update = await refusal(db, () =>
        db
          .update(repayments)
          .set({ amountKobo: 1 })
          .where(eq(repayments.id, repayment.id)),
      );
      expect(update.message).toBe(
        "repayments is append-only: UPDATE is not allowed",
      );

      const remove = await refusal(db, () =>
        db.delete(repayments).where(eq(repayments.id, repayment.id)),
      );
      expect(remove.message).toBe(
        "repayments is append-only: DELETE is not allowed",
      );

      const truncate = await refusal(db, () =>
        db.execute(sql`truncate repayments`),
      );
      expect(truncate.message).toBe(
        "repayments is append-only: TRUNCATE is not allowed",
      );
    },
  );

  rolledBack("refuses to reverse the same repayment twice", async (db) => {
    const { investment } = await seedAlpha(db);
    const repayment = await recordRepayment(
      db,
      investment.id,
      millionNaira(20),
    );
    await recordRepayment(db, investment.id, millionNaira(20), repayment.id);

    const error = await refusal(db, () =>
      recordRepayment(db, investment.id, millionNaira(20), repayment.id),
    );
    expect(error.constraint).toBe("repayments_reverses_id_unique");
  });

  rolledBack("refuses a reversal with a different amount", async (db) => {
    const { investment } = await seedAlpha(db);
    const repayment = await recordRepayment(
      db,
      investment.id,
      millionNaira(20),
    );

    const error = await refusal(db, () =>
      recordRepayment(db, investment.id, millionNaira(5), repayment.id),
    );
    expect(error.message).toBe(
      "A reversal must have the same investment and amount as the repayment it reverses",
    );
  });

  rolledBack("refuses to reverse a reversal", async (db) => {
    const { investment } = await seedAlpha(db);
    const repayment = await recordRepayment(
      db,
      investment.id,
      millionNaira(20),
    );
    const reversal = await recordRepayment(
      db,
      investment.id,
      millionNaira(20),
      repayment.id,
    );

    const error = await refusal(db, () =>
      recordRepayment(db, investment.id, millionNaira(20), reversal.id),
    );
    expect(error.message).toBe("A reversal cannot itself be reversed");
  });
});

describe("audit events", () => {
  rolledBack(
    "refuses to change, delete or truncate an audit event",
    async (db) => {
      const [event] = await db
        .insert(auditEvents)
        .values({ action: "test.recorded", entityType: "test", entityId: "1" })
        .returning();

      const update = await refusal(db, () =>
        db
          .update(auditEvents)
          .set({ action: "edited" })
          .where(eq(auditEvents.id, event!.id)),
      );
      expect(update.message).toBe(
        "audit_events is append-only: UPDATE is not allowed",
      );

      const remove = await refusal(db, () =>
        db.delete(auditEvents).where(eq(auditEvents.id, event!.id)),
      );
      expect(remove.message).toBe(
        "audit_events is append-only: DELETE is not allowed",
      );

      const truncate = await refusal(db, () =>
        db.execute(sql`truncate audit_events`),
      );
      expect(truncate.message).toBe(
        "audit_events is append-only: TRUNCATE is not allowed",
      );
    },
  );
});

describe("report versions", () => {
  rolledBack("refuses a verifier who is the author", async (db) => {
    const { report } = await seedAlpha(db);

    const error = await refusal(db, () =>
      db
        .insert(reportVersions)
        .values({ ...publishedVersion(report.id, 1), verifierId: ANALYST_ID }),
    );
    expect(error.constraint).toBe("report_versions_verifier_not_author");
  });

  rolledBack("refuses a second published version of one report", async (db) => {
    const { report } = await seedAlpha(db);
    await db.insert(reportVersions).values(publishedVersion(report.id, 1));

    const error = await refusal(db, () =>
      db.insert(reportVersions).values(publishedVersion(report.id, 2)),
    );
    expect(error.constraint).toBe("report_versions_one_published");
  });

  rolledBack(
    "accepts an amendment once the old version is superseded",
    async (db) => {
      const { report } = await seedAlpha(db);
      await db
        .insert(reportVersions)
        .values({ ...publishedVersion(report.id, 1), status: "superseded" });
      await db.insert(reportVersions).values(publishedVersion(report.id, 2));

      const published = await db
        .select()
        .from(reportVersions)
        .where(eq(reportVersions.status, "published"));
      expect(published.map((row) => row.version)).toEqual([2]);
    },
  );

  rolledBack("refuses an amendment without a reason", async (db) => {
    const { report } = await seedAlpha(db);

    const error = await refusal(db, () =>
      db
        .insert(reportVersions)
        .values({ ...publishedVersion(report.id, 2), amendmentReason: " " }),
    );
    expect(error.constraint).toBe("report_versions_amendment_reason");
  });

  rolledBack("refuses more sold than procured", async (db) => {
    const { report } = await seedAlpha(db);

    const error = await refusal(db, () =>
      db
        .insert(reportVersions)
        .values({ ...publishedVersion(report.id, 1), soldVolumeKg: 80_001 }),
    );
    expect(error.constraint).toBe("report_versions_sold_within_procured");
  });

  rolledBack("refuses a published version with no verifier", async (db) => {
    const { report } = await seedAlpha(db);

    const error = await refusal(db, () =>
      db.insert(reportVersions).values({
        ...publishedVersion(report.id, 1),
        verifierId: null,
        verifiedAt: null,
      }),
    );
    expect(error.constraint).toBe("report_versions_status_fields");
  });
});

describe("risk alerts", () => {
  rolledBack("keeps the inputs that caused the alert", async (db) => {
    const { transaction } = await seedAlpha(db);
    const [alert] = await db
      .insert(riskAlerts)
      .values(alphaShortfall(transaction.id))
      .returning();

    expect(alert!.details).toEqual({
      kind: "procurement_shortfall",
      plannedVolumeKg: 100_000,
      procuredVolumeKg: 80_000,
      thresholdBps: 1_000,
    });
  });

  rolledBack("refuses details written for another kind", async (db) => {
    const { transaction } = await seedAlpha(db);

    const error = await refusal(db, () =>
      db
        .insert(riskAlerts)
        .values({ ...alphaShortfall(transaction.id), kind: "low_stock_cover" }),
    );
    expect(error.constraint).toBe("risk_alerts_details_match_kind");
  });

  rolledBack("refuses a second open alert of the same kind", async (db) => {
    const { transaction } = await seedAlpha(db);
    await db.insert(riskAlerts).values(alphaShortfall(transaction.id));

    const error = await refusal(db, () =>
      db.insert(riskAlerts).values(alphaShortfall(transaction.id)),
    );
    expect(error.constraint).toBe("risk_alerts_one_open_per_breach");
  });

  rolledBack(
    "accepts a new open alert once the old one is resolved",
    async (db) => {
      const { transaction } = await seedAlpha(db);
      await db.insert(riskAlerts).values({
        ...alphaShortfall(transaction.id),
        status: "resolved",
        resolvedAt: new Date(),
      });
      await db.insert(riskAlerts).values(alphaShortfall(transaction.id));
    },
  );
});

describe("manual risks", () => {
  const manual = async (db: Parameters<typeof seedAlpha>[0]) => {
    const { transaction, report } = await seedAlpha(db);
    const [version] = await db
      .insert(reportVersions)
      .values(publishedVersion(report.id, 1))
      .returning();
    const id = crypto.randomUUID();
    return {
      id,
      transactionId: transaction.id,
      kind: "manual" as const,
      severity: "critical" as const,
      details: { kind: "manual" as const, id },
      reportVersionId: version!.id,
      raisedBy: VERIFIER_ID,
      title: "Warehouse roof leaking",
      finding: "Water on the bottom row of bags.",
    };
  };

  rolledBack("keeps two open manual risks on one transaction", async (db) => {
    const risk = await manual(db);
    await db.insert(riskAlerts).values(risk);
    const id = crypto.randomUUID();
    await db.insert(riskAlerts).values({
      ...risk,
      id,
      details: { kind: "manual", id },
      title: "Scale broken",
    });
  });

  rolledBack("refuses a manual risk without its report", async (db) => {
    const risk = await manual(db);
    const error = await refusal(db, () =>
      db.insert(riskAlerts).values({ ...risk, reportVersionId: null }),
    );
    expect(error.constraint).toBe("risk_alerts_manual_has_finding");
  });

  rolledBack("refuses a rule alert that names a person", async (db) => {
    const { transaction } = await seedAlpha(db);
    const error = await refusal(db, () =>
      db.insert(riskAlerts).values({
        ...alphaShortfall(transaction.id),
        raisedBy: VERIFIER_ID,
      }),
    );
    expect(error.constraint).toBe("risk_alerts_manual_has_finding");
  });

  rolledBack("closes a manual risk only with who and a note", async (db) => {
    const risk = await manual(db);
    const resolved = {
      ...risk,
      status: "resolved" as const,
      resolvedAt: new Date(),
    };
    const error = await refusal(db, () =>
      db.insert(riskAlerts).values(resolved),
    );
    expect(error.constraint).toBe("risk_alerts_manual_closed_with_note");
    await db.insert(riskAlerts).values({
      ...resolved,
      closedBy: VERIFIER_ID,
      closeNote: "Roof repaired; checked on the next visit.",
    });
  });
});

describe("submitted reports", () => {
  rolledBack(
    "refuses to change the findings of a version in review",
    async (db) => {
      const { report } = await seedAlpha(db);
      const [version] = await db
        .insert(reportVersions)
        .values({ ...draftVersion(report.id), status: "in_review" })
        .returning();

      const error = await refusal(db, () =>
        db
          .update(reportVersions)
          .set({ findings: "Rewritten after submission" })
          .where(eq(reportVersions.id, version!.id)),
      );
      expect(error.message).toBe(
        "Report version is in_review: its content can change only while it is a draft",
      );
    },
  );

  rolledBack("refuses to change or delete a published version", async (db) => {
    const { report } = await seedAlpha(db);
    const [version] = await db
      .insert(reportVersions)
      .values(publishedVersion(report.id, 1))
      .returning();

    const change = await refusal(db, () =>
      db
        .update(reportVersions)
        .set({ procuredVolumeKg: 100_000 })
        .where(eq(reportVersions.id, version!.id)),
    );
    expect(change.message).toBe(
      "Report version is published: its content can change only while it is a draft",
    );

    const remove = await refusal(db, () =>
      db.delete(reportVersions).where(eq(reportVersions.id, version!.id)),
    );
    expect(remove.message).toBe(
      "Report version is published: only a draft can be deleted",
    );
  });

  rolledBack("refuses new evidence on a published version", async (db) => {
    const { report } = await seedAlpha(db);
    const [version] = await db
      .insert(reportVersions)
      .values(publishedVersion(report.id, 1))
      .returning();

    const error = await refusal(db, () =>
      db.insert(evidence).values(warehousePhoto(version!.id)),
    );
    expect(error.message).toBe(
      "Report version is published: its evidence and milestones can change only while it is a draft",
    );
  });

  rolledBack(
    "refuses to record a milestone on a version in review",
    async (db) => {
      const { report, milestone } = await seedAlpha(db);
      const [version] = await db
        .insert(reportVersions)
        .values({ ...draftVersion(report.id), status: "in_review" })
        .returning();

      const error = await refusal(db, () =>
        db.insert(reportMilestones).values({
          reportVersionId: version!.id,
          milestoneId: milestone.id,
          completedOn: "2026-03-10",
        }),
      );
      expect(error.message).toBe(
        "Report version is in_review: its evidence and milestones can change only while it is a draft",
      );
    },
  );

  rolledBack("still allows verify, publish and supersede", async (db) => {
    const { report } = await seedAlpha(db);
    const [version] = await db
      .insert(reportVersions)
      .values({ ...draftVersion(report.id), status: "in_review" })
      .returning();
    const byId = eq(reportVersions.id, version!.id);

    await db
      .update(reportVersions)
      .set({
        status: "verified",
        verifierId: VERIFIER_ID,
        verifiedAt: new Date(),
      })
      .where(byId);
    await db
      .update(reportVersions)
      .set({ status: "published", publishedAt: new Date() })
      .where(byId);
    await db.update(reportVersions).set({ status: "superseded" }).where(byId);

    const [row] = await db.select().from(reportVersions).where(byId);
    expect(row!.status).toBe("superseded");
  });

  rolledBack(
    "allows edits again after a version is sent back to draft",
    async (db) => {
      const { report } = await seedAlpha(db);
      const [version] = await db
        .insert(reportVersions)
        .values({ ...draftVersion(report.id), status: "in_review" })
        .returning();
      const byId = eq(reportVersions.id, version!.id);

      await db.update(reportVersions).set({ status: "draft" }).where(byId);
      await db
        .update(reportVersions)
        .set({ findings: "Recounted: 78 tonnes in store" })
        .where(byId);
      const [photo] = await db
        .insert(evidence)
        .values(warehousePhoto(version!.id))
        .returning();
      await db.delete(evidence).where(eq(evidence.id, photo!.id));
      await db.delete(reportVersions).where(byId);

      const remaining = await db.select().from(reportVersions).where(byId);
      expect(remaining).toEqual([]);
    },
  );
});

describe("organisations and roles", () => {
  rolledBack("refuses an investor without an organisation", async (db) => {
    const error = await refusal(db, () =>
      db
        .insert(user)
        .values({ id: "x", name: "X", email: "x@test", role: "investor" }),
    );
    expect(error.constraint).toBe("user_organisation_matches_role");
  });

  rolledBack("refuses Prudent staff with an organisation", async (db) => {
    const { investor } = await seedAlpha(db);

    const error = await refusal(db, () =>
      db.insert(user).values({
        id: "x",
        name: "X",
        email: "x@test",
        role: "prudent_analyst",
        organisationId: investor.id,
        organisationKind: "investor",
      }),
    );
    expect(error.constraint).toBe("user_organisation_matches_role");
  });

  rolledBack(
    "refuses an investee user pointing at an investor organisation",
    async (db) => {
      const { investor } = await seedAlpha(db);

      const error = await refusal(db, () =>
        db.insert(user).values({
          id: "x",
          name: "X",
          email: "x@test",
          role: "investee",
          organisationId: investor.id,
          organisationKind: "investee",
        }),
      );
      expect(error.constraint).toBe("user_organisation_fk");
    },
  );

  rolledBack(
    "refuses a transaction whose investee is an investor",
    async (db) => {
      const { investor, transaction } = await seedAlpha(db);

      const error = await refusal(db, () =>
        db
          .update(transactions)
          .set({ investeeId: investor.id })
          .where(eq(transactions.id, transaction.id)),
      );
      expect(error.constraint).toBe("transactions_investee_fk");
    },
  );
});

describe("report headings and shared evidence", () => {
  rolledBack(
    "lets a report's title and visit change while version 1 is a draft",
    async (db) => {
      const { report } = await seedAlpha(db);
      await db.insert(reportVersions).values(draftVersion(report.id));
      const [changed] = await db
        .update(monitoringReports)
        .set({ title: "March visit, revised", visitedOn: "2026-03-09" })
        .where(eq(monitoringReports.id, report.id))
        .returning();
      expect(changed).toMatchObject({
        title: "March visit, revised",
        visitedOn: "2026-03-09",
      });
    },
  );

  rolledBack(
    "refuses to change the visit date once version 1 is submitted",
    async (db) => {
      const { report } = await seedAlpha(db);
      await db.insert(reportVersions).values(publishedVersion(report.id, 1));
      const error = await refusal(db, () =>
        db
          .update(monitoringReports)
          .set({ visitedOn: "2026-04-30" })
          .where(eq(monitoringReports.id, report.id)),
      );
      expect(error.message).toBe(
        `Report ${report.id} has been submitted: its title and visit date can change only while version 1 is a draft`,
      );
    },
  );

  rolledBack(
    "lets an amendment keep the earlier version's file",
    async (db) => {
      const { report } = await seedAlpha(db);
      const [first] = await db
        .insert(reportVersions)
        .values(draftVersion(report.id))
        .returning();
      await db.insert(evidence).values(warehousePhoto(first!.id));
      await db
        .update(reportVersions)
        .set({
          status: "published",
          verifierId: VERIFIER_ID,
          verifiedAt: new Date(),
          publishedAt: new Date(),
        })
        .where(eq(reportVersions.id, first!.id));
      const [second] = await db
        .insert(reportVersions)
        .values({
          ...draftVersion(report.id),
          version: 2,
          amendmentReason: "Recount",
        })
        .returning();
      const copied = await db
        .insert(evidence)
        .values({ ...warehousePhoto(first!.id), reportVersionId: second!.id })
        .returning();
      expect(copied).toHaveLength(1);
    },
  );

  rolledBack("keeps two overdue milestones open at once", async (db) => {
    const { transaction, milestone } = await seedAlpha(db);
    const overdue = (milestoneId: string) => ({
      transactionId: transaction.id,
      kind: "milestone_overdue" as const,
      severity: "warning" as const,
      details: {
        kind: "milestone_overdue" as const,
        milestoneId,
        title: "First 50 tonnes in store",
        dueOn: "2026-03-31",
      },
    });
    await db.insert(riskAlerts).values(overdue(milestone.id));
    await db.insert(riskAlerts).values(overdue("another-milestone"));
    const error = await refusal(db, () =>
      db.insert(riskAlerts).values(overdue(milestone.id)),
    );
    expect(error.constraint).toBe("risk_alerts_one_open_per_breach");
  });
});

describe("reversal reasons and completed recommendations", () => {
  rolledBack("refuses an amendment without a reason", async (db) => {
    const { report } = await seedAlpha(db);
    await db.insert(reportVersions).values(publishedVersion(report.id, 1));
    const error = await refusal(db, () =>
      db.insert(reportVersions).values({
        ...draftVersion(report.id),
        version: 2,
      }),
    );
    expect(error.constraint).toBe("report_versions_amendment_reason");
  });

  rolledBack("refuses a reversal without a reason", async (db) => {
    const { investment } = await seedAlpha(db);
    const paid = await recordRepayment(db, investment.id, millionNaira(5));
    const error = await refusal(db, () =>
      db.insert(repayments).values({
        investmentId: investment.id,
        amountKobo: millionNaira(5),
        receivedOn: "2026-03-20",
        reference: "Reversal",
        recordedBy: ANALYST_ID,
        reversesId: paid.id,
      }),
    );
    expect(error.constraint).toBe("repayments_reason_on_reversal");
  });

  rolledBack(
    "refuses a completed recommendation that does not say who completed it",
    async (db) => {
      const { transaction } = await seedAlpha(db);
      const [alert] = await db
        .insert(riskAlerts)
        .values(alphaShortfall(transaction.id))
        .returning();
      const error = await refusal(db, () =>
        db.insert(recommendations).values({
          alertId: alert!.id,
          action: "Agree a buying plan",
          responsibleParty: "investee",
          dueOn: "2026-04-30",
          status: "completed",
          createdBy: ANALYST_ID,
        }),
      );
      expect(error.constraint).toBe(
        "recommendations_completion_matches_status",
      );
    },
  );
});
