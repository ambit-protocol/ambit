// SPDX-License-Identifier: Apache-2.0
import { exactFields } from './dsse.mjs';
import { parseReceiptJson } from './verify.mjs';

const ref = s => typeof s === 'string' && s.length > 0;
const time = t => Number.isSafeInteger(t) && t >= 0;
const windowValid = w => time(w.from) && time(w.through) && w.from <= w.through;
const parse = bytes => parseReceiptJson(bytes, { profileLimits: true, integerOnly: true });

// Both inputs come from the receiver. Rows are observations of committed postings,
// including cached responses. Count resource IDs, never requests or approvals.
export function reconcile(queryBytes, historyBytes, actionId, approvalId) {
  if (historyBytes === undefined) return 'history_absent';
  let query, view;
  try { query = parse(queryBytes); view = parse(historyBytes); }
  catch { return 'history_incomplete'; }
  if (!exactFields(query, ['action_id', 'approval_id', 'operation_id', 'attempt_ids', 'from', 'through'])
      || !ref(actionId) || !ref(approvalId) || query.action_id !== actionId || query.approval_id !== approvalId
      || !ref(query.operation_id) || !windowValid(query) || !Array.isArray(query.attempt_ids)
      || !query.attempt_ids.length || !query.attempt_ids.every(ref)
      || !exactFields(view, ['operation_id', 'from', 'through', 'complete', 'postings'])
      || view.operation_id !== query.operation_id || !windowValid(view)
      || typeof view.complete !== 'boolean' || !Array.isArray(view.postings)) return 'history_incomplete';

  const pending = new Set(query.attempt_ids);
  if (pending.size !== query.attempt_ids.length) return 'history_incomplete';
  const postings = new Set();
  for (const row of view.postings) {
    if (!exactFields(row, ['attempt_id', 'posting_id', 'at'])
        || !ref(row.attempt_id) || !ref(row.posting_id) || !time(row.at)
        || row.at < view.from || row.at > view.through) return 'history_incomplete';
    if (row.at < query.from || row.at > query.through) continue;
    pending.delete(row.attempt_id);
    postings.add(row.posting_id);
  }
  if (postings.size > 1) return 'duplicate_effect';
  if (!view.complete || view.from > query.from || view.through < query.through
      || pending.size || postings.size !== 1) return 'history_incomplete';
  return 'single_effect';
}
