import { nairaToKobo } from "@prudent/domain";
import { formatNairaWords } from "@prudent/ui/lib/format";

/** The words under a naira field, such as "₦5 million", once it reads cleanly. */
export function nairaWords(text: string): string | null {
  const parsed = nairaToKobo(text);
  return parsed.ok && parsed.value > 0 ? formatNairaWords(parsed.value) : null;
}
