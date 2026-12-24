import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  exchangeRateProvider,
  PRICE_PROVIDERS,
  SourceFailure,
} from "../src/index.js";

// Saved answers from the real services, 24 Dec 2026; the live ones are never called.
const fixture = (name: string) =>
  readFileSync(join(__dirname, "fixtures", name), "utf8");
const IMF = fixture("imf-soybeans.xml");
const RATES = fixture("exchange-rate-usd.json");
const imf = PRICE_PROVIDERS.imf;
if (!imf) throw new Error("The IMF provider is not registered");

function answer(body: string, status = 200) {
  const fetchMock = vi.fn(() =>
    Promise.resolve(new Response(body, { status })),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("IMF prices", () => {
  it("reads 36 months, dated at month end, in US cents per tonne", async () => {
    const fetchMock = answer(IMF);
    const prices = await imf.fetchHistory("G001.PSOYB.USD.M", "2023-12-01");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.imf.org/external/sdmx/2.1/data/PCPS/G001.PSOYB.USD.M?startPeriod=2023-12",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(prices).toHaveLength(36);
    expect(prices[0]?.observedOn).toBe("2023-12-31");
    // OBS_VALUE="445.171479476899" for 2026-M11.
    expect(prices.at(-1)).toEqual({
      observedOn: "2026-11-30",
      amountMinor: 445_17,
      currency: "USD",
    });
  });

  it.each([
    ["an empty answer", ""],
    ["no months", IMF.replace(/<Obs\b[^>]*>/g, "")],
    [
      "a zero price",
      IMF.replace('OBS_VALUE="445.171479476899"', 'OBS_VALUE="0"'),
    ],
    [
      "a malformed price",
      IMF.replace('OBS_VALUE="445.171479476899"', 'OBS_VALUE="n/a"'),
    ],
    [
      "a malformed month",
      IMF.replace('TIME_PERIOD="2026-M11"', 'TIME_PERIOD="2026-13"'),
    ],
    ["another series", IMF.replace('INDICATOR="PSOYB"', 'INDICATOR="PMAIZMT"')],
    ["an HTML error page", "<html><body>Service unavailable</body></html>"],
  ])("refuses %s", async (_case, body) => {
    answer(body);
    await expect(
      imf.fetchHistory("G001.PSOYB.USD.M", "2023-12-01"),
    ).rejects.toBeInstanceOf(SourceFailure);
  });

  it("refuses an HTTP error and an unreachable or slow service", async () => {
    answer("busy", 503);
    await expect(
      imf.fetchHistory("G001.PSOYB.USD.M", "2023-12-01"),
    ).rejects.toThrow("answered with HTTP 503");
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("fetch failed")));
    await expect(
      imf.fetchHistory("G001.PSOYB.USD.M", "2023-12-01"),
    ).rejects.toThrow("could not be reached: fetch failed");
    vi.stubGlobal("fetch", () =>
      Promise.reject(new DOMException("timed out", "TimeoutError")),
    );
    await expect(
      imf.fetchHistory("G001.PSOYB.USD.M", "2023-12-01"),
    ).rejects.toThrow("no answer within 10 seconds");
  });

  it("refuses a series key that is not monthly without calling the IMF", async () => {
    const fetchMock = answer(IMF);
    await expect(
      imf.fetchHistory("G001.PSOYB.USD.A", "2023-12-01"),
    ).rejects.toThrow(SourceFailure);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("exchange rate", () => {
  it("reads naira per dollar, dated in Lagos", async () => {
    answer(RATES);
    await expect(exchangeRateProvider.fetchRate("USD", "NGN")).resolves.toEqual(
      {
        base: "USD",
        quote: "NGN",
        rate: "1398.91711",
        observedOn: "2026-12-24",
        sourceName: "ExchangeRate-API",
        sourceUrl: "https://www.exchangerate-api.com",
      },
    );
  });

  const rates = JSON.parse(RATES) as { rates: Record<string, number> };
  it.each([
    ["an empty answer", ""],
    ["something other than JSON", "<html></html>"],
    ["a failed result", JSON.stringify({ ...rates, result: "error" })],
    ["no naira rate", JSON.stringify({ ...rates, rates: { USD: 1 } })],
    ["a zero rate", JSON.stringify({ ...rates, rates: { NGN: 0 } })],
    ["a rate in words", JSON.stringify({ ...rates, rates: { NGN: "1398" } })],
    [
      "no update time",
      JSON.stringify({ ...rates, time_last_update_unix: null }),
    ],
    ["a list", "[]"],
  ])("refuses %s", async (_case, body) => {
    answer(body);
    await expect(
      exchangeRateProvider.fetchRate("USD", "NGN"),
    ).rejects.toBeInstanceOf(SourceFailure);
  });

  it("refuses a pair that is not two currency codes", async () => {
    await expect(exchangeRateProvider.fetchRate("usd", "NGN")).rejects.toThrow(
      SourceFailure,
    );
  });
});
