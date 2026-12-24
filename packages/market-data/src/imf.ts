import { decimalToScaled, lastDayOfMonth } from "@prudent/domain";
import { fetchBody, SourceFailure, type PriceProvider } from "./sources.js";

const SOURCE = "IMF Primary Commodity Prices";
const API = "https://api.imf.org/external/sdmx/2.1/data/PCPS";
// Country, indicator, currency and frequency: G001.PSOYB.USD.M is the world
// soybean price in US dollars per tonne, monthly.
const SERIES_KEY = /^([A-Z0-9]+)\.([A-Z0-9]+)\.([A-Z]{3})\.M$/;
const PERIOD = /^(\d{4})-M(0[1-9]|1[0-2])$/;
const ELEMENT_ATTRIBUTES = /([A-Z_]+)="([^"]*)"/g;

function attributes(element: string): Map<string, string> {
  return new Map(
    [...element.matchAll(ELEMENT_ATTRIBUTES)].map(
      ([, name = "", value = ""]) => [name, value],
    ),
  );
}

/**
 * The IMF's monthly averages, free and without a key. The answer is SDMX
 * structure-specific XML with one flat <Obs> element per month, so its
 * attributes are read directly rather than through a general XML parser.
 */
export const imfProvider: PriceProvider = {
  sourceName: SOURCE,
  sourceUrl: "https://data.imf.org/en/datasets/IMF.RES:PCPS",

  async fetchHistory(externalId, from) {
    const key = SERIES_KEY.exec(externalId);
    if (!key)
      throw new SourceFailure(`${externalId} is not a monthly IMF series`);
    const [, country, indicator, currency = ""] = key;
    const body = await fetchBody(
      `${API}/${externalId}?startPeriod=${from.slice(0, 7)}`,
      SOURCE,
    );
    if (!body.includes("<message:StructureSpecificData")) {
      throw new SourceFailure(`${SOURCE} sent something other than price data`);
    }
    const series = [...body.matchAll(/<Series\b[^>]*>/g)].map(([element]) =>
      attributes(element),
    );
    if (
      series.length !== 1 ||
      series[0]?.get("COUNTRY") !== country ||
      series[0]?.get("INDICATOR") !== indicator ||
      series[0]?.get("DATA_TRANSFORMATION") !== currency
    ) {
      throw new SourceFailure(
        `${SOURCE} did not send the ${externalId} series`,
      );
    }

    const observations = [...body.matchAll(/<Obs\b[^>]*>/g)].map(
      ([element]) => {
        const values = attributes(element);
        const period = PERIOD.exec(values.get("TIME_PERIOD") ?? "");
        const amountMinor = decimalToScaled(values.get("OBS_VALUE") ?? "", 2);
        // One bad month means the answer cannot be trusted, so all of it fails.
        if (!period || amountMinor === null) {
          throw new SourceFailure(
            `${SOURCE} sent a month that is not a positive price: ${element}`,
          );
        }
        return {
          // A monthly average is for the whole month, so it is dated at its end.
          observedOn: lastDayOfMonth(Number(period[1]), Number(period[2])),
          amountMinor,
          currency,
        };
      },
    );
    if (observations.length === 0) {
      throw new SourceFailure(`${SOURCE} sent no prices for ${externalId}`);
    }
    return observations.sort((a, b) =>
      a.observedOn.localeCompare(b.observedOn),
    );
  },
};
