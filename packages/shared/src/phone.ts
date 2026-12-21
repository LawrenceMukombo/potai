/**
 * Zambian E.164 mobile numbering validator & normaliser.
 * Standard Zambian mobile prefixes: +260 9x xxx xxxx, +260 7x xxx xxxx, +260 5x xxx xxxx.
 */

const ZAMBIA_E164_REGEX = /^\+260[579]\d{8}$/;

export function normaliseZambianPhone(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('0') && cleaned.length === 10) {
    return `+260${cleaned.slice(1)}`;
  }
  if (cleaned.startsWith('260') && cleaned.length === 12) {
    return `+${cleaned}`;
  }
  return cleaned;
}

export function isValidZambianE164(phone: string): boolean {
  return ZAMBIA_E164_REGEX.test(phone);
}

export function maskPhoneForDisplay(phoneE164: string): string {
  if (phoneE164.length < 7) return '***';
  return `${phoneE164.slice(0, 6)}****${phoneE164.slice(-2)}`;
}
