// Money, weight and rates are whole numbers. Products such as kilograms times
// kobo per tonne pass 2^53 long before the inputs do, so every multiplication
// happens in BigInt and only the final result comes back as a number.

export function toBig(value: number): bigint {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Expected a whole number, received ${value}`);
  }
  return BigInt(value);
}

export function fromBig(value: bigint): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result)) {
    throw new RangeError(`Result ${value} is too large to represent exactly`);
  }
  return result;
}

export function divideRoundingUp(dividend: bigint, divisor: bigint): bigint {
  return (dividend + divisor - 1n) / divisor;
}

export function requirePositive(value: number, name: string): bigint {
  const big = toBig(value);
  if (big <= 0n) {
    throw new RangeError(`${name} must be above zero, received ${value}`);
  }
  return big;
}
