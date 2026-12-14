// SPDX-License-Identifier: Apache-2.0
import { validMapping, checkReadback } from './readback.mjs';
import { mapRefundGrant } from './rar.mjs';
import { reconcile } from './history.mjs';
import { exactFields } from './dsse.mjs';
import { canonicalJson, isObject, sha256 } from './protocol.mjs';
import { isReceiptDigest, parseReceiptJson, verifyAmbitReceipt } from './verify.mjs';
import { money, readInput, ref, time } from './receiver-input.mjs';
import { cumulative } from './cumulative.mjs';
import { historicalStatus } from './status.mjs';
import { checkSequence } from './checkpoint.mjs';
import { traceInclusion } from './trace-inclusion.mjs';

const idSet = ids => Array.isArray(ids) && ids.every(ref) && new Set(ids).size === ids.length;

function validInput(input) {
  const fields = ['profile', 'action', 'evaluated_at', 'approval', 'delegation'];
  if (!isObject(input)) return false;
  if (Object.hasOwn(input, 'readback_mapping')) {
    if (!validMapping(input.readback_mapping)) return false;
    fields.push('readback_mapping');
  }
  if (Object.hasOwn(input, 'seen_approval_ids')) {
    if (!idSet(input.seen_approval_ids)) return false;
    fields.push('seen_approval_ids');
  }
  const { action: a, approval: p, delegation: d } = input;
  return exactFields(input, fields) && input.profile === 'ambit-expectation-v1' && time(input.evaluated_at)
    && exactFields(a, ['id', 'tool_path', 'semantics']) && ref(a.id) && ref(a.tool_path)
    && isObject(a.semantics) && ref(a.semantics.operation) && ref(a.semantics.target) && money(a.semantics.amount)
    && exactFields(p, ['id', 'decision', 'approver', 'delegation_ref', 'action_id', 'semantic_fingerprint'])
    && [p.id, p.approver, p.delegation_ref, p.action_id].every(ref)
    && ['approve', 'deny'].includes(p.decision) && isReceiptDigest(p.semantic_fingerprint)
    && exactFields(d, ['id', 'approver', 'tool_path', 'operation', 'target', 'limit', 'expires_at'])
    && [d.id, d.approver, d.tool_path, d.operation, d.target].every(ref) && money(d.limit) && time(d.expires_at);
}

function compare(payload, input) {
  if (isObject(input) && input.approval == null) return 'missing_approval';
  if (isObject(input) && input.delegation == null) return 'missing_delegation';
  if (!validInput(input)) return 'invalid_expectation';

  const { action, approval, delegation, evaluated_at } = input;
  const { id, tool_path, semantics } = action;
  const fingerprint = sha256(canonicalJson({ semantics, tool_path }));
  if (payload.decision !== 'allow' || payload.action.id !== id || payload.action.tool_path !== tool_path
      || canonicalJson(payload.action.semantics) !== canonicalJson(semantics)
      || payload.action.semantic_fingerprint !== fingerprint) return 'expectation_mismatch';

  // The r1 semantic fingerprint intentionally omits the occurrence ID.
  if (approval.decision !== 'approve' || payload.authority.approver_ref !== approval.id
      || approval.action_id !== id || approval.semantic_fingerprint !== fingerprint
      || approval.delegation_ref !== payload.authority.delegation_ref) return 'approval_not_bound';

  const { amount, operation, target } = semantics;
  const { limit } = delegation;
  if (delegation.id !== approval.delegation_ref || delegation.approver !== approval.approver
      || delegation.tool_path !== tool_path || delegation.operation !== operation || delegation.target !== target
      || amount.unit !== limit.unit || amount.scale !== limit.scale
      || evaluated_at >= delegation.expires_at) return 'approver_out_of_scope';

  return 'ok';
}

function matchScope(payload, input, grantBytes) {
  if (grantBytes !== undefined) {
    // No defaults or overwrites of existing receiver terms.
    if (!exactFields(input?.action, ['id'])) return 'invalid_expectation';
    const mapped = mapRefundGrant(grantBytes, input.action.id, input.evaluated_at);
    if (mapped.code !== 'ok') return mapped.code;
    input.action = mapped.action;
    if (isObject(input.approval) && !ref(input.approval.approver)) return 'missing_approver';
  }
  return compare(payload, input);
}

const readbackReasons = {
  no_mapping: 'Readback meaning was not checked because the receiver supplied no mapping.',
  receipt_failed: 'Readback meaning was not checked because the receipt did not verify.',
  invalid_input: 'Readback meaning was not checked because the expected terms or mapping were unavailable or invalid.',
  ok: 'The mapped target, amount in minor units, currency and status match the receiver’s terms.',
  readback_mismatch: 'At least one mapped field is missing or differs from the receiver’s terms.',
  invalid_readback: 'The bound bytes could not be interpreted as strict profile JSON.',
};

export function inspectExpectation(envelopeBytes, receiverBytes, options = {}) {
  // Use the same envelope and evidence snapshots for r1 and the receiver checks.
  const bytes = Buffer.from(envelopeBytes);
  let readback;
  const receipt = verifyAmbitReceipt(bytes, {
    ...options,
    loadEvidence(ref) {
      const supplied = options.loadEvidence?.(ref);
      if (supplied !== undefined) readback = Buffer.from(supplied);
      return readback;
    },
  });
  const out = {
    receipt, expectation: 'not_checked', authorization: 'not_checked', prior_use: 'not_checked',
    readback_meaning: 'not_checked', readback_reason: readbackReasons.receipt_failed,
    reconciliation: 'not_checked',
  };
  const requested = (...keys) => keys.some(k => options[k + 'Bytes'] !== undefined);
  if (requested('budget', 'postings')) out.cumulative = 'not_checked';
  if (requested('dispatch', 'status', 'later')) out.status = 'not_checked';
  if (requested('later')) out.reevaluation = 'not_checked';
  if (requested('range', 'checkpoint')) out.sequence = 'not_checked';
  if (requested('trace', 'anchor', 'proof')) out.trace_inclusion = 'not_checked';
  if (receipt !== 'ok') return out;
  const envelope = parseReceiptJson(bytes);
  const payload = parseReceiptJson(Buffer.from(envelope.payload, 'base64'));
  out.reconciliation = reconcile(options.queryBytes, options.historyBytes,
    payload.action.id, payload.authority.approver_ref);
  const input = readInput(receiverBytes);
  // Keep the single-call ceiling separate so a known overage can also
  // be reported against the cumulative ceiling on a complete history.
  const scope = matchScope(payload, input, options.grantBytes);
  out.authorization = scope === 'ok' && BigInt(input.action.semantics.amount.value) > BigInt(input.delegation.limit.value)
    ? 'approver_out_of_scope' : scope;
  if (out.cumulative) Object.assign(out, cumulative(scope === 'ok' ? input : null,
    options.budgetBytes, options.postingsBytes));
  if (out.status) Object.assign(out, historicalStatus(payload, bytes, options));
  if (out.sequence) Object.assign(out, checkSequence(bytes, options.rangeBytes, options.checkpointBytes));
  if (out.trace_inclusion) out.trace_inclusion = traceInclusion(options.traceBytes, bytes, options.anchorBytes, options.proofBytes);
  out.expectation = out.authorization;
  if (out.authorization === 'ok') {
    out.prior_use = !input.seen_approval_ids ? 'history_absent'
      : input.seen_approval_ids.includes(input.approval.id) ? 'approval_replayed' : 'not_seen';
    if (out.prior_use === 'approval_replayed') out.expectation = out.prior_use;
  }

  if (isObject(input) && !Object.hasOwn(input, 'readback_mapping')) {
    out.readback_reason = readbackReasons.no_mapping;
  } else if (validMapping(input?.readback_mapping) && ref(input.action?.semantics?.target)
      && money(input.action.semantics.amount)) {
    out.readback_meaning = checkReadback(readback, input.readback_mapping, input.action.semantics);
    out.readback_reason = readbackReasons[out.readback_meaning];
    if (out.expectation === 'ok' && out.readback_meaning !== 'ok') out.expectation = out.readback_meaning;
  } else {
    out.readback_reason = readbackReasons.invalid_input;
  }
  return out;
}

export function verifyExpectation(envelopeBytes, receiverBytes, options) {
  const { receipt, expectation, readback_meaning, readback_reason } =
    inspectExpectation(envelopeBytes, receiverBytes, options);
  return { receipt, expectation, readback_meaning, readback_reason };
}
