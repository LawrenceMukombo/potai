import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateBpsNgwee, formatZmw, kwachaToNgwee } from './money.js';
import { isValidZambianE164, maskPhoneForDisplay, normaliseZambianPhone } from './phone.js';

test('money: integer ngwee conversion and formatting', () => {
  assert.equal(kwachaToNgwee(4500), 450_000);
  assert.equal(formatZmw(450_000), 'K4,500');
  assert.equal(formatZmw(450_050), 'K4,500.50');
  assert.equal(formatZmw(450_000, { showDecimalsIfZero: true }), 'K4,500.00');
  assert.throws(() => kwachaToNgwee(12.5), RangeError);
  assert.throws(() => formatZmw(-100), RangeError);
});

test('money: basis points calculation for K4,500 at 4% = K180', () => {
  const commission = calculateBpsNgwee(450_000, 400);
  assert.equal(commission, 18_000);
  assert.equal(formatZmw(commission), 'K180');
});

test('phone: Zambian E.164 normalisation and validation', () => {
  assert.equal(normaliseZambianPhone('0971 234 567'), '+260971234567');
  assert.equal(normaliseZambianPhone('260761234567'), '+260761234567');
  assert.equal(isValidZambianE164('+260971234567'), true);
  assert.equal(isValidZambianE164('+260551234567'), true);
  assert.equal(isValidZambianE164('+260111234567'), false);
  assert.equal(isValidZambianE164('0971234567'), false);
  assert.equal(maskPhoneForDisplay('+260971234567'), '+26097****67');
});
