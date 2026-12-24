import { lagosToday, rateText } from "@prudent/domain";
import {
  fetchBody,
  SourceFailure,
  type ExchangeRateProvider,
} from "./sources.js";

const SOURCE = "ExchangeRate-API";
const CURRENCY = /^[A-Z]{3}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The open endpoint, free and without a key. Its terms ask for a visible
 * "Rates By Exchange Rate API" link wherever a rate from it is shown.
 */
export const exchangeRateProvider: ExchangeRateProvider = {
  async fetchRate(base, quote) {
    if (!CURRENCY.test(base) || !CURRENCY.test(quote)) {
      throw new SourceFailure(`${base}/${quote} is not a currency pair`);
    }
    const body = await fetchBody(
      `https://open.er-api.com/v6/latest/${base}`,
      SOURCE,
    );
    let answer: unknown;
    try {
      answer = JSON.parse(body);
    } catch {
      throw new SourceFailure(`${SOURCE} sent something other than JSON`);
    }
    if (
      !isRecord(answer) ||
      answer.result !== "success" ||
      answer.base_code !== base ||
      !isRecord(answer.rates)
    ) {
      throw new SourceFailure(`${SOURCE} did not send ${base} rates`);
    }
    const updated = answer.time_last_update_unix;
    const value = answer.rates[quote];
    const rate =
      typeof value === "number" && Number.isFinite(value)
        ? rateText(String(value))
        : null;
    if (rate === null) {
      throw new SourceFailure(
        `${SOURCE} sent no positive ${base}/${quote} rate`,
      );
    }
    if (
      typeof updated !== "number" ||
      !Number.isSafeInteger(updated) ||
      updated <= 0
    ) {
      throw new SourceFailure(
        `${SOURCE} did not say when the rate was updated`,
      );
    }
    return {
      base,
      quote,
      rate,
      observedOn: lagosToday(new Date(updated * 1000)),
      sourceName: SOURCE,
      sourceUrl: "https://www.exchangerate-api.com",
    };
  },
};
