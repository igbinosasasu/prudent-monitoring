/** Every source call gives up after this long, so a slow source cannot hang a refresh. */
const SOURCE_TIMEOUT_MS = 10_000;

/** A source answered with nothing usable: no figure from it may be stored. */
export class SourceFailure extends Error {
  override name = "SourceFailure";
}

/** One figure per tonne, as the source published it. */
export interface PriceObservation {
  /** YYYY-MM-DD: the day the figure is for. */
  observedOn: string;
  /** Minor units of `currency` per tonne, rounded to the nearest, halves up. */
  amountMinor: number;
  /** ISO 4217 code, such as USD. */
  currency: string;
}

/** Adding a price source means writing one of these and naming it in index.ts. */
export interface PriceProvider {
  readonly sourceName: string;
  /** A page where people can see the source's figures for themselves. */
  readonly sourceUrl: string;
  /**
   * Every figure from `from` (YYYY-MM-DD) onwards, oldest first. Throws
   * SourceFailure rather than return an empty, zero or malformed answer.
   */
  fetchHistory(externalId: string, from: string): Promise<PriceObservation[]>;
}

export interface ExchangeRate {
  base: string;
  quote: string;
  /** Units of quote per one unit of base, at most eight decimal places. */
  rate: string;
  /** YYYY-MM-DD in Lagos: the day the source last updated the rate. */
  observedOn: string;
  sourceName: string;
  sourceUrl: string;
}

export interface ExchangeRateProvider {
  fetchRate(base: string, quote: string): Promise<ExchangeRate>;
}

/** The body of a successful answer, or SourceFailure naming what went wrong. */
export async function fetchBody(url: string, source: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
    });
  } catch (error) {
    const reason =
      error instanceof Error && error.name === "TimeoutError"
        ? `no answer within ${SOURCE_TIMEOUT_MS / 1000} seconds`
        : error instanceof Error
          ? error.message
          : String(error);
    throw new SourceFailure(`${source} could not be reached: ${reason}`);
  }
  if (!response.ok) {
    throw new SourceFailure(`${source} answered with HTTP ${response.status}`);
  }
  const body = await response.text();
  if (body.trim() === "")
    throw new SourceFailure(`${source} sent an empty answer`);
  return body;
}
