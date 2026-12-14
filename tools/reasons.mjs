// SPDX-License-Identifier: Apache-2.0
// Wording follows TRACE verification-outcome-statements.md at
// 9cf7c2e1463f7f436a975684bcb81691544078f2. Each sentence is scoped to its own evidence.
const receipt = {
  ok: 'The receipt signatures, action fingerprint and supplied readback digest verified under the supplied trust settings.',
  invalid_signature: 'The signature requirements were not met.',
  invalid_receipt: 'The receipt failed the selected format’s input rules.',
  untrusted_issuer: 'The receiver found no unique usable trust binding for this receipt.',
  digest_mismatch: 'An action fingerprint or evidence digest differed from the receipt.',
  missing_evidence: 'The required evidence was unavailable.',
  unknown_outcome: 'The issuer explicitly recorded an unknown outcome.',
  unsupported_algorithm: 'This runtime lacks a required signature algorithm.',
};
const resolution = {
  ok: 'The referenced digest matches the complete receipt envelope under the local resolver policy.',
  malformed: 'The pointer is malformed for this example.',
  unresolved: 'The local resolver does not recognize this reference.',
  reference_type_unresolved: 'The receiver lacks an accepted declaration for this type.',
  digest_mismatch: 'The supplied envelope differs from the referenced digest.',
};
const authorization = {
  ok: 'The call and approval match the supplied terms and delegation at the receiver’s evaluation time.',
  expectation_mismatch: 'The receipt decision or call differs from the receiver’s expected action.',
  approval_not_bound: 'The supplied approval does not cover this occurrence with these terms and references.',
  approver_out_of_scope: 'The supplied delegation does not cover this reviewer and call at the chosen time.',
  invalid_expectation: 'The receiver input fails the expectation profile.',
  missing_approval: 'The receiver supplied no approval record.',
  missing_approver: 'The approval has no usable reviewer identity.',
  missing_delegation: 'The receiver supplied no delegation record.',
  invalid_grant: 'The supplied grant fails the example mapping’s strict input rules.',
  unsupported_grant: 'The grant type has no supported receiver mapping.',
  ambiguous_grant: 'Multiple authorization details prevent a unique grant selection.',
  grant_out_of_time: 'The evaluation time falls outside the granted interval.',
};
const prior = {
  history_absent: 'Prior approval use was not checked because the receiver supplied no snapshot.',
  not_seen: 'The approval ID was absent from the supplied prior-use snapshot.',
  approval_replayed: 'The approval ID already appears in the supplied prior-use snapshot.',
};
const reconciliation = {
  history_absent: 'No resource history was supplied to count postings for this operation.',
  history_incomplete: 'The supplied history is insufficient to count postings across the requested attempts and window.',
  single_effect: 'The supplied history reports one distinct posting for this operation in the requested window.',
  duplicate_effect: 'The supplied history reports multiple distinct postings for this operation in the requested window.',
};

const cumulative = {
  within_grant: 'Distinct prior postings and this action fit the grant in the supplied complete case history.',
  cumulative_over_grant: 'Distinct prior postings and this action together exceed the grant for this case.',
  history_absent: 'The receiver supplied no prior posting history for this grant.',
  history_incomplete: 'The terms or history are insufficient to total this case across the grant window.',
};
const status = {
  valid_at_dispatch: 'The supplied snapshot covers every delegation hop at dispatch and each pinned key at dispatch and signing.',
  revoked_before_dispatch: 'A delegation hop or signing key was already revoked at dispatch.',
  expired_before_dispatch: 'A delegation hop or key had expired at dispatch or a key had expired by signing.',
  key_revoked_before_signing: 'A pinned key was already revoked at the evidenced signing time.',
  status_time_unproven: 'Independent time evidence is missing for dispatch, signing or a status event.',
  status_unavailable: 'The receiver lacks a complete applicable status snapshot for this evaluation.',
};
const sequence = {
  included: 'The receipt is in the witnessed range and all presented digests match its committed order.',
  gap_detected: 'The requested receipt or a committed position is missing or the presented range has different contents.',
  reordered: 'The presented digests cover the witnessed range in a different order.',
  checkpoint_untrusted: 'The supplied checkpoint, witness or range evidence failed the receiver’s checks.',
  no_checkpoint: 'Without a trusted checkpoint the verifier cannot say that nothing is missing.',
};
const inclusion = {
  included: 'The TRACE record citing these receipt bytes belongs to the pinned tree but this proof does not establish range completeness.',
  checkpoint_untrusted: 'The TRACE record or inclusion proof failed the receiver’s anchor check.',
  no_checkpoint: sequence.no_checkpoint,
};

function finding(code, sentence, applicable = true, skipped = false) {
  if (!sentence) throw new Error('Missing reason for ' + code);
  return { applicable, code, sentence, ...(skipped && { skip_reason: sentence }) };
}
const skip = (reason, applicable = true) => finding('not_checked', reason, applicable, true);
const result = (code, messages) => finding(code, messages[code], true,
  ['history_absent', 'status_unavailable', 'no_checkpoint', 'unsupported_algorithm', 'unsupported_grant'].includes(code));

export function describe(r, format) {
  const edge = r.citations?.[0];
  if (edge) r = { ...r, pointer: edge.pointer, resolution: edge.digest };
  const native = ['trace', 'capsule'].includes(format);
  const legacy = ['file-sha256', 'cava.receipt.v1'].includes(format);
  const checked = r.receipt === 'ok' && !legacy;
  const receiver = r.authorization !== undefined;
  const checks = {
    parent: native ? skip('Parent authentication requires the native verifier and was not run here.')
      : skip('The input has no parent record.', false),
    resolution: !native ? skip('A bare input has no parent pointer.', false)
      : r.pointer !== 'ok' ? skip('Resolution was skipped because the pointer is malformed.')
        : result(r.resolution, resolution),
  };
  if (native) checks.pointer = finding(r.pointer, r.pointer === 'ok'
    ? 'The reference has the expected structure.' : resolution.malformed);
  if (r.receipt === 'not_checked') checks.receipt = skip('The reference did not resolve to matching bytes.');
  else if (legacy) checks.receipt = result(r.receipt, {
    ...receipt, ok: 'The historical digest matched under the selected digest-only mode.',
    digest_mismatch: 'The historical digest differs from the expected value.',
    invalid_signature: 'The historical format cannot meet the hybrid signature requirement.',
  });
  else checks.receipt = result(r.receipt, receipt);
  if (edge && native) {
    checks.digest = checks.resolution;
    checks.child = checks.receipt;
  } else if (edge) {
    checks.parent = checks.receipt = result(r.receipt, {
      ...receipt, ok: 'The r1 parent verified and binds the supplied evidence bytes.',
    });
    checks.pointer = edge.pointer === 'not_checked' ? skip('No authenticated evidence pointer was available.')
      : finding(edge.pointer, edge.pointer === 'ok' ? 'The evidence reference matches the selected child type.'
        : 'The evidence reference does not match the selected child type.');
    checks.digest = checks.resolution = edge.digest === 'not_checked'
      ? skip('The receiver could not use this pointer.')
      : result(edge.digest, {
        ok: 'The exact child bytes match the evidence digest.',
        unresolved: 'The receiver supplied no child bytes.',
        digest_mismatch: 'The supplied child bytes differ from the evidence digest.',
      });
    checks.child = finding(edge.child, edge.sentence, true, edge.child === 'child_not_checked');
  }

  const unavailable = legacy ? 'The historical mode supports digest checks only.'
    : r.receipt === 'not_checked' ? 'The child was not checked because the reference did not resolve.'
    : !checked ? 'The receipt check returned a result other than ok.' : 'This case supplies no receiver expectation.';
  checks.authorization = receiver && checked ? result(r.authorization, authorization)
    : skip(unavailable, receiver);
  checks.prior_use = receiver && checked && r.prior_use !== 'not_checked' ? result(r.prior_use, prior)
    : skip(receiver && checked ? 'Prior use was skipped because no in-scope approval matched.' : unavailable, receiver);
  checks.readback_meaning = r.readback_meaning && r.readback_meaning !== 'not_checked'
    ? finding(r.readback_meaning, r.readback_reason)
    : skip(r.readback_reason ?? 'Readback meaning was not checked because this case supplies no mapping.', receiver);
  checks.reconciliation = receiver && checked ? result(r.reconciliation, reconciliation)
    : skip(unavailable, receiver);
  for (const [key, messages] of Object.entries({ cumulative, status, reevaluation: status, sequence, trace_inclusion: inclusion })) {
    if (r[key] === undefined) continue;
    checks[key] = !checked ? skip(unavailable)
      : key === 'cumulative' && r.cumulative_reason === 'currency'
        ? finding(r[key], 'A prior posting uses a different currency or scale so the receiver rejected the sum.')
        : result(r[key], messages);
  }
  checks.outcome = checked
    ? finding('not_established', 'No independently authenticated resource or rail record establishes the business outcome.')
    : skip(unavailable, !legacy);
  return checks;
}
