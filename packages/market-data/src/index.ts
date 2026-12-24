import { imfProvider } from "./imf.js";
import type { PriceProvider } from "./sources.js";

export { exchangeRateProvider } from "./exchange-rate.js";
export {
  SourceFailure,
  type ExchangeRate,
  type PriceObservation,
} from "./sources.js";

/** Keyed by a commodity's price source; one without an entry is priced by hand. */
export const PRICE_PROVIDERS: Readonly<Record<string, PriceProvider>> = {
  imf: imfProvider,
};
