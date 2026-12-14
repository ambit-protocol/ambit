// SPDX-License-Identifier: Apache-2.0
import { exactFields } from './dsse.mjs';
import { readInput, ref, time } from './receiver-input.mjs';
import { sha256 } from './protocol.mjs';

const unavailable = 'status_unavailable';
const unproven = 'status_time_unproven';
const independent = (event, issuer) => event.time_evidence === 'independent'
  && event.source !== 'issuer' && event.source !== issuer;
const timed = (event, fields) => exactFields(event, [...fields, 'source', 'time_evidence'])
  || exactFields(event, [...fields, 'source']);

// The receiver authenticates the dispatch record and chooses the full path.
// A snapshot cannot select a shorter path or omit a protected hybrid member.
function evaluate(snapshot, dispatch, payload, digest) {
  if (!exactFields(dispatch, ['envelope_sha256', 'hop_ids', 'approved_at', 'dispatch', 'signing'])
      || dispatch.envelope_sha256 !== digest
      || !exactFields(snapshot, ['policy', 'evaluated_at', 'complete_through', 'hops', 'keys'])
      || !ref(snapshot.policy) || !time(snapshot.evaluated_at)
      || snapshot.complete_through !== snapshot.evaluated_at) return unavailable;
  const { hop_ids: ids, dispatch: sent, signing } = dispatch;
  const { hops, keys, evaluated_at: asOf } = snapshot;
  if (!time(dispatch.approved_at) || !time(sent?.at) || dispatch.approved_at > sent.at
      || !Array.isArray(ids) || !ids.length || !ids.every(ref) || new Set(ids).size !== ids.length
      || ids.at(-1) !== payload.authority.delegation_ref
      || !Array.isArray(hops) || ids.length !== hops.length || ids.some((id, i) => id !== hops[i]?.id)
      || !Array.isArray(keys) || payload.signers.length !== keys.length
      || payload.signers.some((s, i) => s.keyid !== keys[i]?.id)) return unavailable;
  for (const event of [sent, signing]) {
    if (!timed(event, ['at']) || !ref(event.source) || !time(event.at) || event.at > asOf) return unavailable;
    if (!independent(event, payload.issuer)) return unproven;
  }

  const findings = new Set();
  for (const [records, isKey] of [[hops, false], [keys, true]]) {
    for (const entry of records) {
      if (!exactFields(entry, ['id', 'source', 'valid_from', 'expires_at', 'revocations'])
          || !ref(entry.source) || !time(entry.valid_from) || !time(entry.expires_at)
          || entry.valid_from >= entry.expires_at || !Array.isArray(entry.revocations)) return unavailable;
      for (const at of isKey ? [sent.at, signing.at] : [sent.at]) {
        if (at < entry.valid_from) return unavailable;
        if (at >= entry.expires_at) findings.add('expired_before_dispatch');
      }
      for (const event of entry.revocations) {
        if (!timed(event, ['effective_at', 'known_at']) || !ref(event.source)
            || !time(event.effective_at) || !time(event.known_at) || event.known_at > asOf) return unavailable;
        if (!independent(event, payload.issuer)) return unproven;
        if (isKey && event.effective_at <= signing.at) findings.add('key_revoked_before_signing');
        else if (event.effective_at <= sent.at) findings.add('revoked_before_dispatch');
      }
    }
  }
  return ['key_revoked_before_signing', 'revoked_before_dispatch', 'expired_before_dispatch']
    .find(code => findings.has(code)) ?? 'valid_at_dispatch';
}

export function historicalStatus(payload, envelope, { dispatchBytes, statusBytes, laterBytes }) {
  const dispatch = readInput(dispatchBytes);
  const original = readInput(statusBytes);
  const digest = sha256(envelope);
  const out = { status: evaluate(original, dispatch, payload, digest) };
  if (laterBytes !== undefined) {
    const later = readInput(laterBytes);
    out.reevaluation = time(original?.evaluated_at) && time(later?.evaluated_at)
      && later.evaluated_at > original.evaluated_at
      ? evaluate(later, dispatch, payload, digest) : unavailable;
  }
  return out;
}
