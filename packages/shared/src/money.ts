/**
 * ZMW integer minor-unit (ngwee) money utilities.
 * 1 ZMW = 100 ngwee. Floating-point financial arithmetic is strictly prohibited.
 */

export const ZMW_CURRENCY = 'ZMW' as const;
export const NGWEE_PER_KWACHA = 100;

export function assertValidNgwee(amountNgwee: number, label = 'amountNgwee'): void {
  if (!Number.isSafeInteger(amountNgwee) || amountNgwee < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer in ngwee`);
  }
}

export function kwachaToNgwee(kwachaInteger: number): number {
  if (!Number.isSafeInteger(kwachaInteger) || kwachaInteger < 0) {
    throw new RangeError('kwachaInteger must be a non-negative safe integer');
  }
  return kwachaInteger * NGWEE_PER_KWACHA;
}

/**
 * Deterministic basis-points calculation using integer half-up rounding.
 * Example: 450000 ngwee * 400 bps (4%) = 18000 ngwee (K180.00).
 */
export function calculateBpsNgwee(amountNgwee: number, bps: number): number {
  assertValidNgwee(amountNgwee, 'amountNgwee');
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > 10_000) {
    throw new RangeError('bps must be an integer between 0 and 10000');
  }
  const bigAmount = BigInt(amountNgwee);
  const bigBps = BigInt(bps);
  const rounded = (bigAmount * bigBps + 5_000n) / 10_000n;
  const asNumber = Number(rounded);
  assertValidNgwee(asNumber, 'calculatedBpsNgwee');
  return asNumber;
}

export function formatZmw(amountNgwee: number, options?: { showDecimalsIfZero?: boolean }): string {
  assertValidNgwee(amountNgwee, 'amountNgwee');
  const kwacha = Math.floor(amountNgwee / NGWEE_PER_KWACHA);
  const ngwee = amountNgwee % NGWEE_PER_KWACHA;
  const formattedKwacha = kwacha.toLocaleString('en-ZM');
  if (ngwee === 0 && !options?.showDecimalsIfZero) {
    return `K${formattedKwacha}`;
  }
  return `K${formattedKwacha}.${String(ngwee).padStart(2, '0')}`;
}
