/**
 * What an amount field shows while someone types: digits grouped with
 * commas, at most one point and `places` decimals. The caret is kept after
 * the same digit it followed, so typing, pasting or deleting in the middle
 * never throws it to the end.
 */
export function formatAmountInput(
  raw: string,
  caret: number,
  places: number,
): { text: string; caret: number } {
  // Count the digits and point before the caret; commas and symbols are noise.
  let before = 0;
  let digits = "";
  let pointSeen = false;
  for (let index = 0; index < raw.length; index += 1) {
    const character = raw.charAt(index);
    const kept =
      (character >= "0" && character <= "9") ||
      (character === "." && places > 0 && !pointSeen);
    if (!kept) continue;
    if (character === ".") pointSeen = true;
    digits += character;
    if (index < caret) before += 1;
  }

  const point = digits.indexOf(".");
  const whole = point === -1 ? digits : digits.slice(0, point);
  const fraction =
    point === -1 ? null : digits.slice(point + 1, point + 1 + places);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const text = fraction === null ? grouped : `${grouped}.${fraction}`;

  let seen = 0;
  let position = 0;
  while (position < text.length && seen < before) {
    if (text.charAt(position) !== ",") seen += 1;
    position += 1;
  }
  return { text, caret: position };
}
