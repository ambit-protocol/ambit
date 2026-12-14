// SPDX-License-Identifier: Apache-2.0
import { exactFields } from './dsse.mjs';
import { money, readInput, ref, time } from './receiver-input.mjs';

const incomplete = reason => ({ cumulative: 'history_incomplete', cumulative_reason: reason });

// The authenticated expectation supplies the current occurrence and its limit.
// The receiver's view spans operations, unlike a single retry query.
export function cumulative(input, budgetBytes, postingsBytes) {
  if (postingsBytes === undefined) return { cumulative: 'history_absent' };
  const q = readInput(budgetBytes), view = readInput(postingsBytes);
  if (!input || !exactFields(q, ['case_key', 'grant_id', 'action_id', 'valid_from'])
      || !ref(q.case_key) || q.grant_id !== input.delegation.id || q.action_id !== input.action.id
      || !time(q.valid_from) || q.valid_from > input.evaluated_at) return incomplete('scope');
  if (!exactFields(view, ['from', 'through', 'complete', 'postings'])
      || !time(view.from) || !time(view.through) || view.complete !== true
      || view.from > q.valid_from || view.through < input.evaluated_at
      || !Array.isArray(view.postings)) return incomplete('coverage');

  const { limit } = input.delegation;
  let total = BigInt(input.action.semantics.amount.value);
  const seen = new Map();
  for (const row of view.postings) {
    if (!exactFields(row, ['case_key', 'grant_id', 'action_id', 'posting_id', 'at', 'amount'])
        || ![row.case_key, row.grant_id, row.action_id, row.posting_id].every(ref)
        || !time(row.at) || row.at < view.from || row.at > view.through || !money(row.amount)) {
      return incomplete('posting');
    }
    if (row.case_key !== q.case_key || row.grant_id !== q.grant_id
        || row.at < q.valid_from || row.at > input.evaluated_at) continue;
    if (row.amount.unit !== limit.unit || row.amount.scale !== limit.scale) return incomplete('currency');
    if (row.action_id === q.action_id) return incomplete('not_prior');
    const prior = seen.get(row.posting_id);
    if (prior) {
      if (prior.amount.value !== row.amount.value || prior.action_id !== row.action_id) return incomplete('conflict');
      continue;
    }
    seen.set(row.posting_id, row);
    total += BigInt(row.amount.value);
  }
  return {
    cumulative: total > BigInt(limit.value) ? 'cumulative_over_grant' : 'within_grant',
    cumulative_detail: { prior_postings: seen.size, total_minor: String(total), limit },
  };
}
