// SPDX-License-Identifier: Apache-2.0
import { exactFields } from './dsse.mjs';
import { parseReceiptJson } from './verify.mjs';

export const ref = s => typeof s === 'string' && s.length > 0;
export const time = t => Number.isSafeInteger(t) && t >= 0;
export function readInput(bytes) {
  try { return parseReceiptJson(bytes, { profileLimits: true, integerOnly: true }); }
  catch { return null; }
}

export function money(m) {
  return exactFields(m, ['value', 'scale', 'unit'])
    && ref(m.value) && /^(0|[1-9][0-9]{0,37})$/.test(m.value)
    && ref(m.scale) && /^(0|[1-9][0-9]?)$/.test(m.scale)
    && ref(m.unit) && /^[A-Z]{3}$/.test(m.unit);
}
