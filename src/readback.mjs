// SPDX-License-Identifier: Apache-2.0
import { exactFields } from './dsse.mjs';
import { parseReceiptJson } from './verify.mjs';

const pointers = ['target', 'amount_minor', 'currency', 'status'];

export function validMapping(mapping) {
  return exactFields(mapping, [...pointers, 'expected_status'])
    && typeof mapping.expected_status === 'string' && mapping.expected_status.length > 0
    && pointers.every(k => typeof mapping[k] === 'string'
      && mapping[k].startsWith('/') && !/~(?![01])/.test(mapping[k]));
}

// RFC 6901 string form. Look up only actual JSON members, never array properties.
function resolve(value, path) {
  for (const token of path.slice(1).split('/')) {
    const key = token.replaceAll('~1', '/').replaceAll('~0', '~');
    if (Array.isArray(value) && !/^(0|[1-9][0-9]*)$/.test(key)) return;
    if (value === null || typeof value !== 'object' || !Object.hasOwn(value, key)) return;
    value = value[key];
  }
  return value;
}

export function checkReadback(bytes, mapping, { target, amount }) {
  let data;
  try { data = parseReceiptJson(bytes, { profileLimits: true, integerOnly: true }); }
  catch { return 'invalid_readback'; }
  const minor = resolve(data, mapping.amount_minor);
  return resolve(data, mapping.target) === target
    && (typeof minor === 'string' || Number.isSafeInteger(minor)) && String(minor) === amount.value
    && resolve(data, mapping.currency) === amount.unit
    && resolve(data, mapping.status) === mapping.expected_status ? 'ok' : 'readback_mismatch';
}
