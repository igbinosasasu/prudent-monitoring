import type { NestExpressApplication } from "@nestjs/platform-express";
import {
  commodities,
  createDatabase,
  exchangeRates,
  marketPrices,
  organisations,
} from "@prudent/db";
import { testDatabaseUrl } from "@prudent/db/testing";
import { lagosToday } from "@prudent/domain";
import { eq } from "drizzle-orm";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import request from "supertest";
import type { App } from "supertest/types";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { signIn, startTestApp, WEB_ORIGIN } from "./test-app";

// The answers the IMF and ExchangeRate-API really gave on 24 Dec 2026. The
// live services are never called: every fetch is answered from these.
const fixture = (name: string) =>
  readFileSync(
    join(__dirname, "../../../packages/market-data/test/fixtures", name),
    "utf8",
  );
const IMF = fixture("imf-soybeans.xml");
const RATES = fixture("exchange-rate-usd.json");
const NOVEMBER = 'OBS_VALUE="445.171479476899"';

let app: NestExpressApplication;
let server: App;
const database = createDatabase(testDatabaseUrl());
const cookies: Record<string, string> = {};
const ids: Record<string, string> = {};

const PEOPLE = {
  analyst: "analyst@prudent.example",
  verifier: "verifier@prudent.example",
  secondVerifier: "second.verifier@prudent.example",
  investorB: "investor.b@capital.example",
  alpha: "alpha@commodities.example",
} as const;
type Person = keyof typeof PEOPLE;

async function idOf(rows: Promise<{ id: string }[]>): Promise<string> {
  const [row] = await rows;
  if (!row) throw new Error("Seed row missing");
  return row.id;
}

/** Prices are shared by every test file, so this one leaves none behind. */
async function clearPrices() {
  await database.db.delete(marketPrices);
  await database.db.delete(exchangeRates);
}

beforeAll(async () => {
  await clearPrices();
  app = await startTestApp();
  server = app.getHttpServer();
  for (const [name, email] of Object.entries(PEOPLE)) {
    cookies[name] = await signIn(server, email);
  }
  for (const slug of ["sesame", "soybeans", "lithium"]) {
    ids[slug] = await idOf(
      database.db
        .select({ id: commodities.id })
        .from(commodities)
        .where(eq(commodities.slug, slug)),
    );
  }
  for (const name of ["Investor A", "Horizon Trading"]) {
    ids[name] = await idOf(
      database.db
        .select({ id: organisations.id })
        .from(organisations)
        .where(eq(organisations.name, name)),
    );
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await clearPrices();
  await app.close();
  await database.pool.end();
});

/** Answers the IMF and the rate service with these bodies, or fails them. */
function sources(imf: string | Error, rates: string | Error) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const answer = url.startsWith("https://api.imf.org/")
        ? imf
        : url.startsWith("https://open.er-api.com/")
          ? rates
          : new Error(`Unexpected call to ${url}`);
      return answer instanceof Error
        ? Promise.reject(answer)
        : Promise.resolve(new Response(answer));
    }),
  );
}

function call(
  who: Person,
  method: "get" | "post",
  path: string,
  body?: object,
) {
  const pending = request(server)
    [method](`/api${path}`)
    .set("origin", WEB_ORIGIN)
    .set("cookie", cookies[who] ?? "");
  return body ? pending.send(body) : pending;
}

interface CommodityPrices {
  commodity: { slug: string };
  price: {
    koboPerTonne: number;
    amountMinor: number;
    currency: string;
    observedOn: string;
    origin: string;
    fetchedAt: string;
    ageDays: number;
    outOfDate: boolean;
    rate: { nairaPerUnit: string; observedOn: string } | null;
  } | null;
  missing: string | null;
  history: unknown[];
}

async function prices(who: Person = "analyst") {
  const response = await call(who, "get", "/prices");
  expect(response.status).toBe(200);
  const list = response.body as CommodityPrices[];
  return new Map(list.map((entry) => [entry.commodity.slug, entry]));
}

async function refresh() {
  const response = await call("analyst", "post", "/prices/refresh");
  expect(response.status, JSON.stringify(response.body)).toBe(201);
  return response.body as {
    ran: boolean;
    outcomes: { subject: string; status: string; problem: string | null }[];
  };
}

/** A Lagos calendar date, as the API judges dates. */
function daysAgo(days: number): string {
  const date = new Date(`${lagosToday(new Date())}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

describe("when both services are down", () => {
  it("keeps every page working and says why there is no price", async () => {
    sources(new TypeError("fetch failed"), new TypeError("fetch failed"));
    const result = await refresh();
    expect(result.ran).toBe(true);
    expect(result.outcomes).toEqual([
      expect.objectContaining({ subject: "Soybeans", status: "failed" }),
    ]);
    expect((await prices()).get("soybeans")).toMatchObject({
      price: null,
      missing: "no_price",
    });
    for (const path of [
      "/transactions",
      "/portfolio",
      "/alerts",
      "/activity",
    ]) {
      expect((await call("analyst", "get", path)).status, path).toBe(200);
    }
  });
});

describe("the live soybean price", () => {
  let horizonId = "";

  it("stores the IMF figure in dollars and the rate beside it, converting when read", async () => {
    sources(IMF, RATES);
    const result = await refresh();
    expect(
      result.outcomes.map(({ subject, status }) => [subject, status]),
    ).toEqual([
      ["Soybeans", "updated"],
      ["USD to NGN", "updated"],
    ]);
    const soybeans = (await prices()).get("soybeans");
    expect(soybeans?.history).toHaveLength(36);
    expect(soybeans?.price).toMatchObject({
      amountMinor: 445_17,
      currency: "USD",
      observedOn: "2026-11-30",
      origin: "live",
      // 44,517 cents at 1398.91711 naira per dollar, to the nearest kobo.
      koboPerTonne: 62_275_593,
      rate: { nairaPerUnit: "1398.91711", observedOn: "2026-12-24" },
    });
  });

  it("refuses an empty, zero or malformed answer and keeps the last price", async () => {
    const before = (await prices()).get("soybeans")?.price;
    for (const [imf, rates] of [
      [
        "",
        JSON.stringify({
          result: "success",
          base_code: "USD",
          rates: { NGN: 0 },
        }),
      ],
      [IMF.replace(NOVEMBER, 'OBS_VALUE="0"'), "not json"],
      [IMF.replace(NOVEMBER, 'OBS_VALUE="n/a"'), "{}"],
    ] as const) {
      sources(imf, rates);
      const result = await refresh();
      expect(result.outcomes.map((outcome) => outcome.status)).toEqual([
        "failed",
        "failed",
      ]);
      expect(result.outcomes.every((outcome) => outcome.problem)).toBe(true);
    }
    expect((await prices()).get("soybeans")?.price).toEqual(before);
  });

  it("opens a low-cover alert when Horizon is published at the IMF price", async () => {
    const created = await call("analyst", "post", "/transactions", {
      investeeId: ids["Horizon Trading"],
      commodityId: ids.soybeans,
      title: "Horizon soybeans, priced from the IMF",
      activity: "Aggregate soybeans around Kaduna and sell to feed mills.",
      location: "Kaduna",
      plannedVolumeKg: 80_000,
      procurementPriceKoboPerTonne: 520_000_00,
      projectedSalePriceKoboPerTonne: 700_000_00,
      shortfallThresholdBps: 1_000,
      startsOn: "2026-10-01",
      endsOn: "2027-12-31",
      investments: [
        {
          investorId: ids["Investor A"],
          principalKobo: 50_000_000_00,
          principalDueOn: "2027-12-31",
          contractStartsOn: "2026-10-01",
          contractEndsOn: "2027-12-31",
        },
      ],
      milestones: [{ title: "All soybeans sold", dueOn: "2027-11-30" }],
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    horizonId = (created.body as { id: string }).id;

    const report = await call(
      "analyst",
      "post",
      `/transactions/${horizonId}/reports`,
      {
        title: "Kaduna aggregation centre visit",
        visitedOn: daysAgo(3),
        findings: "76 tonnes of soybeans in store, none sold.",
        procuredVolumeKg: 76_000,
        soldVolumeKg: 0,
        milestones: [],
      },
    );
    expect(report.status).toBe(201);
    const reportId = (report.body as { id: string }).id;
    for (const [who, action] of [
      ["analyst", "submit"],
      ["verifier", "verify"],
      ["secondVerifier", "publish"],
    ] as const) {
      const moved = await call(who, "post", `/reports/${reportId}/${action}`);
      expect(moved.status, JSON.stringify(moved.body)).toBe(201);
    }

    const detail = await call("analyst", "get", `/transactions/${horizonId}`);
    // 76 tonnes at NGN 622,755.93 is NGN 47.33m against NGN 50m owed.
    expect(detail.body.monitoring.cover).toEqual({
      known: true,
      coverHundredths: 94,
      low: true,
    });
    expect(detail.body.market).toEqual({
      estimatedMargin: { koboPerTonne: 102_755_93, bps: 1_976 },
      // NGN 50m over 76 tonnes, rounded up to the kobo.
      breakEven: { koboPerTonne: 657_894_74, roomBps: -565 },
    });

    const alerts = await call(
      "analyst",
      "get",
      `/transactions/${horizonId}/alerts`,
    );
    expect(alerts.body).toEqual([
      expect.objectContaining({
        status: "open",
        severity: "critical",
        figures: expect.objectContaining({
          kind: "low_stock_cover",
          coverHundredths: 94,
          price: {
            koboPerTonne: 62_275_593,
            amountMinor: 445_17,
            currency: "USD",
            observedOn: "2026-11-30",
            sourceName: "IMF Primary Commodity Prices",
            origin: "live",
            rate: {
              nairaPerUnit: "1398.91711",
              observedOn: "2026-12-24",
              sourceName: "ExchangeRate-API",
            },
          },
        }),
      }),
    ]);
  });

  it("resolves the alert when the price rises", async () => {
    sources(IMF.replace(NOVEMBER, 'OBS_VALUE="500.00"'), RATES);
    const result = await refresh();
    expect(result.outcomes.map((outcome) => outcome.status)).toEqual([
      "updated",
      "unchanged",
    ]);
    const alerts = await call(
      "analyst",
      "get",
      `/transactions/${horizonId}/alerts`,
    );
    expect(alerts.body).toEqual([
      expect.objectContaining({ status: "resolved" }),
    ]);
  });

  it("hides the break-even price from an investor", async () => {
    const detail = await call("analyst", "get", `/transactions/${horizonId}`);
    expect(detail.body.market.breakEven).not.toBeNull();
    const investorA = await signIn(server, "investor.a@capital.example");
    const asInvestor = await request(server)
      .get(`/api/transactions/${horizonId}`)
      .set("origin", WEB_ORIGIN)
      .set("cookie", investorA);
    expect(asInvestor.status).toBe(200);
    expect(asInvestor.body.market.breakEven).toBeNull();
    expect(asInvestor.body.market.estimatedMargin).not.toBeNull();
  });
});

describe("prices recorded by Prudent", () => {
  const quote = (observedOn: string, naira: number) => ({
    koboPerTonne: naira * 100,
    observedOn,
    sourceName: "Kano produce market survey",
    sourceUrl: null,
  });

  it("records a naira price, audited, and marks one older than its limit as out of date", async () => {
    const recorded = await call(
      "analyst",
      "post",
      `/commodities/${ids.sesame}/prices`,
      quote(daysAgo(60), 1_400_000),
    );
    expect(recorded.status, JSON.stringify(recorded.body)).toBe(201);
    expect(recorded.body.price).toMatchObject({
      koboPerTonne: 1_400_000_00,
      currency: "NGN",
      origin: "recorded",
      rate: null,
      ageDays: 60,
      staleAfterDays: 45,
      outOfDate: true,
    });
    const fresh = await call(
      "verifier",
      "post",
      `/commodities/${ids.lithium}/prices`,
      {
        ...quote(daysAgo(0), 1_200_000),
        sourceUrl: "https://example.com/lithium",
      },
    );
    expect(fresh.status).toBe(201);
    expect(fresh.body.price).toMatchObject({ ageDays: 0, outOfDate: false });

    const activity = await call("analyst", "get", "/activity?limit=200");
    expect(activity.body.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: "market_price.recorded",
          details: expect.objectContaining({ commodity: "Sesame" }),
        }),
      ]),
    );
  });

  it("refuses a price for a fed commodity, a future date and a repeat", async () => {
    const fed = await call(
      "analyst",
      "post",
      `/commodities/${ids.soybeans}/prices`,
      quote(daysAgo(1), 600_000),
    );
    expect(fed.status).toBe(409);
    const future = await call(
      "analyst",
      "post",
      `/commodities/${ids.sesame}/prices`,
      quote(daysAgo(-2), 1_400_000),
    );
    expect(future.status).toBe(400);
    const repeat = await call(
      "analyst",
      "post",
      `/commodities/${ids.sesame}/prices`,
      quote(daysAgo(60), 1_300_000),
    );
    expect(repeat.status).toBe(409);
    const insecure = await call(
      "analyst",
      "post",
      `/commodities/${ids.sesame}/prices`,
      { ...quote(daysAgo(1), 1_300_000), sourceUrl: "http://example.com" },
    );
    expect(insecure.status).toBe(400);
  });

  it("lets neither an investor nor an investee record a price", async () => {
    for (const who of ["investorB", "alpha"] as const) {
      const response = await call(
        who,
        "post",
        `/commodities/${ids.sesame}/prices`,
        quote(daysAgo(1), 1),
      );
      expect(response.status, who).toBe(403);
    }
    const refreshed = await call("alpha", "post", "/prices/refresh");
    expect(refreshed.status).toBe(403);
  });
});

describe("who sees which prices", () => {
  /** The commodities of the transactions the person can open. */
  async function ownCommodities(who: Person) {
    const response = await call(who, "get", "/transactions");
    const rows = response.body as { commodity: { slug: string } }[];
    return [...new Set(rows.map((row) => row.commodity.slug))].sort();
  }

  it("shows an investor or investee only the commodities in its own transactions", async () => {
    for (const who of ["investorB", "alpha"] as const) {
      expect([...(await prices(who)).keys()], who).toEqual(
        await ownCommodities(who),
      );
    }
    // Alpha deals only in sesame, so the other two are held back from it.
    expect([...(await prices("alpha")).keys()]).toEqual(["sesame"]);
    expect([...(await prices("analyst")).keys()]).toEqual([
      "lithium",
      "sesame",
      "soybeans",
    ]);
  });
});
