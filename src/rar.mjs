// SPDX-License-Identifier: Apache-2.0
import mapping from '../profiles/rar-refund-v1.json' with { type: 'json' };
import { exactFields } from './dsse.mjs';
import { parseReceiptJson } from './verify.mjs';

const time = t => Number.isSafeInteger(t) && t >= 0;

// Takes the resource server's granted projection, never an authorization request.
// The caller authenticates it and supplies the independent occurrence and clock.
export function mapRefundGrant(bytes, occurrence, evaluatedAt) {
  let grant;
  try { grant = parseReceiptJson(bytes, { profileLimits: true, integerOnly: true }); }
  catch { return { code: 'invalid_grant' }; }
  if (!exactFields(grant, ['authorization_details']) || !Array.isArray(grant.authorization_details)
      || !grant.authorization_details.length) return { code: 'invalid_grant' };
  if (grant.authorization_details.length !== 1) return { code: 'ambiguous_grant' };
  const [entry] = grant.authorization_details;
  if (entry?.type !== mapping.type) return { code: 'unsupported_grant' };
  if (!exactFields(entry, ['type', ...Object.keys(mapping.fields)])) return { code: 'invalid_grant' };
  const { operation, account, currency, amount_minor, valid_from, expires_at } = entry;
  if (operation !== mapping.operation || typeof account !== 'string' || !account
      || typeof currency !== 'string' || !Object.hasOwn(mapping.currency_scale, currency)
      || !Number.isSafeInteger(amount_minor) || amount_minor < 0
      || !time(valid_from) || !time(expires_at) || valid_from >= expires_at) return { code: 'invalid_grant' };
  if (!time(evaluatedAt) || typeof occurrence !== 'string' || !occurrence) return { code: 'invalid_expectation' };
  if (evaluatedAt < valid_from || evaluatedAt >= expires_at) return { code: 'grant_out_of_time' };
  const amount = { unit: currency, scale: mapping.currency_scale[currency], value: String(amount_minor) };
  const action = { id: occurrence, tool_path: mapping.tool_path, semantics: { operation, target: account, amount } };
  return { code: 'ok', action, valid_from, expires_at };
}
