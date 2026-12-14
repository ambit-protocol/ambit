// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkSequence } from '../src/checkpoint.mjs';
import { inspectExpectation } from '../src/expectation.mjs';
import { sha256 } from '../src/protocol.mjs';
import { traceInclusion } from '../src/trace-inclusion.mjs';
import { evaluateCase, runCase } from '../tools/case-runner.mjs';

const encode = o => Buffer.from(JSON.stringify(o));
const path = file => fileURLToPath(new URL('../' + file, import.meta.url));
const fixture = name => path('test-vectors/receiver-3/' + name + '.json');
const bytes = name => readFileSync(fixture(name));
const json = name => JSON.parse(bytes(name));
function inspect(inputs, options) {
  return inspectExpectation(inputs.envelope, inputs.receiver, {
    loadTrust: () => JSON.parse(inputs.trust), loadEvidence: () => inputs.readback, ...options,
  });
}

test('cumulative totals use exact minor units and require an unambiguous prior history', () => {
  const { inputs } = evaluateCase('grant-second');
  const check = (view, budget = inputs.budget) => inspect(inputs, { budgetBytes: budget, postingsBytes: view });
  assert.deepEqual(runCase('grant-repeated').cumulative_detail,
    { prior_postings: 1, total_minor: '4500', limit: json('first-receiver').delegation.limit });
  assert.equal(runCase('grant-second').cumulative_detail.total_minor, '6000');
  assert.equal(runCase('grant-currency').cumulative_reason, 'currency');
  const view = json('postings'), [row] = view.postings;
  for (const patch of [{ through: view.through - 1 }, { postings: null },
    { postings: [row, { ...row, amount: { ...row.amount, value: '10' } }] },
    { postings: [{ ...row, action_id: 'action-second' }] },
    { postings: [{ ...row, amount: { ...row.amount, scale: '0' } }] }]) {
    assert.equal(check(encode({ ...view, ...patch })).cumulative, 'history_incomplete');
  }
  for (const value of [1.5, '02', '-1', 2500, '1e3', '']) {
    row.amount.value = value;
    assert.equal(check(encode(view)).cumulative, 'history_incomplete');
  }
  row.amount.value = '9007199254740993';
  assert.equal(check(encode(view)).cumulative_detail.total_minor, '9007199254743993');
  assert.equal(check(inputs.postings, encode({ ...json('budget'), grant_id: 'other' })).cumulative, 'history_incomplete');
});

test('a single overage remains visible and a mapped RAR call uses the separate grant ceiling', () => {
  const { inputs } = evaluateCase('grant-first');
  const receiver = JSON.parse(inputs.receiver);
  receiver.delegation.limit.value = '2000';
  const over = inspect({ ...inputs, receiver: encode(receiver) }, {
    budgetBytes: inputs.budget, postingsBytes: inputs.postings,
  });
  assert.equal(over.authorization, 'approver_out_of_scope');
  assert.equal(over.cumulative, 'cumulative_over_grant');

  const mapped = evaluateCase('rar-control').inputs;
  const budget = { ...json('budget'), action_id: JSON.parse(mapped.receiver).action.id };
  const out = inspect(mapped, { grantBytes: mapped.grant, budgetBytes: encode(budget), postingsBytes: bytes('empty') });
  assert.equal(out.authorization, 'ok');
  assert.equal(out.cumulative, 'within_grant');
  assert.equal(out.cumulative_detail.total_minor, '2500');
});

test('dispatch and signing use independent times, every hop and both protected keys', () => {
  const { inputs } = evaluateCase('status-compromise');
  const check = (s, d = json('dispatch')) => inspect(inputs, { statusBytes: encode(s), dispatchBytes: encode(d) }).status;
  const s = json('status'), d = json('dispatch');
  for (const member of [...s.hops, ...s.keys]) {
    const saved = member.expires_at;
    member.expires_at = d.dispatch.at;
    assert.equal(check(s), 'expired_before_dispatch');
    member.expires_at = saved;
  }
  for (const patch of [{ keys: s.keys.slice(1) }, { keys: [...s.keys].reverse() },
    { hops: [...s.hops].reverse() }, { policy: '' }]) assert.equal(check({ ...s, ...patch }), 'status_unavailable');
  assert.equal(check(s, { ...d, envelope_sha256: '0'.repeat(64) }), 'status_unavailable');
  assert.equal(check(s, { ...d, dispatch: { ...d.dispatch, source: 'issuer' } }), 'status_time_unproven');
  s.keys[0].revocations.push({ effective_at: d.dispatch.at, known_at: d.dispatch.at,
    source: 'key-directory', time_evidence: 'independent' });
  assert.equal(check(s), 'key_revoked_before_signing');
  d.signing.at = d.dispatch.at - 1;
  assert.equal(check(s, d), 'revoked_before_dispatch');
  s.keys[0].revocations[0].effective_at++;
  assert.equal(check(s, d), 'valid_at_dispatch');
});

test('later evidence preserves the original and cannot replace a removed pin', () => {
  const { inputs } = evaluateCase('status-compromise');
  const original = { dispatchBytes: inputs.dispatch, statusBytes: inputs.status };
  const before = inspect(inputs, original);
  const after = inspect(inputs, { ...original, laterBytes: inputs.later });
  assert.deepEqual(after, { ...before, reevaluation: 'key_revoked_before_signing' });
  assert.deepEqual(inputs.status, bytes('status'));
  assert.deepEqual(inspect(inputs, original), before);
  assert.equal(inspect(inputs, { ...original, laterBytes: inputs.status }).reevaluation, 'status_unavailable');
  const trust = json('retained');
  trust.bindings.shift();
  const missing = inspect(inputs, { ...original, loadTrust: () => trust });
  assert.equal(missing.receipt, 'untrusted_issuer');
  assert.equal(missing.status, 'not_checked');
});

test('the two COSE signatures, projection, path, pins and exact envelope all matter', () => {
  const { inputs } = evaluateCase('sequence-included');
  const check = (ev, pin = json('range'), receipt = inputs.envelope) => checkSequence(receipt, encode(pin), encode(ev));
  for (const change of [
    (e, p) => { p.log_key = p.witness_key; },
    (e, p) => { p.log_id += '-other'; },
    e => { e.witness_path.reverse(); },
    e => { e.checkpoint.mmr_size++; },
    e => { e.checkpoint.witnesses[0].leaf_index = 0; },
    e => { e.checkpoint.witnesses[0].ts_url += '/'; },
    e => { e.checkpoint.witnesses[0].entry_hash = '0'.repeat(64); },
    e => {
      const w = e.checkpoint.witnesses[0], buf = Buffer.from(w.receipt_b64, 'base64');
      buf[buf.length - 1] ^= 1;
      w.receipt_b64 = buf.toString('base64');
    },
    (e, p) => {
      const buf = Buffer.from(e.checkpoint.cose, 'base64url');
      buf[buf.length - 1] ^= 1;
      e.checkpoint.cose = buf.toString('base64url');
      p.checkpoint_sha256 = sha256(buf);
    },
  ]) {
    const ev = json('checkpoint'), pin = json('range');
    change(ev, pin);
    assert.deepEqual(check(ev, pin), { sequence: 'checkpoint_untrusted' });
  }
  const pin = json('range');
  pin.first_seq = pin.last_seq = 2;
  pin.presented = pin.presented.slice(1, 2);
  assert.equal(check(json('checkpoint'), pin).sequence, 'included');
  const changed = Buffer.concat([inputs.envelope, Buffer.of(32)]);
  assert.deepEqual(check(json('checkpoint'), pin, changed), { sequence: 'gap_detected', receipt_in_range: false });
  assert.equal(runCase('sequence-middle').receipt_in_range, true);
  assert.equal(runCase('sequence-outside').receipt_in_range, false);
  assert.match(runCase('sequence-absent').checks.sequence.sentence, /cannot say that nothing is missing/);
});

test('TRACE membership is scoped to the exact citation and independent anchor', () => {
  const { inputs } = evaluateCase('trace-anchor-included');
  const parent = JSON.parse(inputs.parent);
  parent.iat++;
  assert.equal(traceInclusion(encode(parent), inputs.envelope, inputs.anchor, inputs.proof), 'checkpoint_untrusted');
  assert.equal(traceInclusion(inputs.parent, bytes('first'), inputs.anchor, inputs.proof), 'checkpoint_untrusted');
  assert.equal(traceInclusion(inputs.parent, inputs.envelope, inputs.anchor, encode({ leaf_index: 1, audit_path: [] })),
    'checkpoint_untrusted');
  assert.equal(runCase('trace-anchor-included').checks.sequence, undefined);
});

test('optional checks fail closed and remain separate on the local receiver CLI', () => {
  const file = name => path('test-vectors/ambit-expectation-v1/' + name + '.json');
  const run = (...args) => spawnSync(process.execPath, [path('tools/expect-check.mjs'), ...args], { encoding: 'utf8' });
  const base = [file('valid-hybrid'), path('test-vectors/receiver-2/mapped.json'), file('trust'), file('refund-readback')];
  const options = ['--range', fixture('range'), '--checkpoint', fixture('checkpoint'),
    '--dispatch', fixture('dispatch'), '--status', fixture('status')];
  const control = run(...base, ...options);
  assert.equal(control.status, 0, control.stderr);
  assert.equal(JSON.parse(control.stdout).sequence, 'included');
  const later = run(...base, ...options, '--later', fixture('later'));
  assert.equal(later.status, 1);
  assert.equal(JSON.parse(later.stdout).status, 'valid_at_dispatch');
  assert.equal(JSON.parse(later.stdout).reevaluation, 'key_revoked_before_signing');
  assert.equal(run(...base, '--range', fixture('range')).status, 1);
  assert.equal(run(...base, '--later', fixture('later')).status, 2);
  const over = run(...['second', 'second-receiver', 'trust', 'second-readback'].map(fixture),
    '--budget', fixture('budget'), '--postings', fixture('postings'));
  assert.equal(over.status, 1);
  assert.equal(JSON.parse(over.stdout).cumulative, 'cumulative_over_grant');
});

test('failed r1 and malformed evidence never yield positive optional findings', () => {
  const { inputs } = evaluateCase('sequence-included');
  const options = Object.fromEntries(['budget', 'postings', 'range', 'checkpoint', 'dispatch', 'status', 'later']
    .map(k => [k + 'Bytes', bytes(k)]));
  const failed = inspect(inputs, { ...options, loadTrust: () => null });
  for (const key of ['cumulative', 'status', 'reevaluation', 'sequence']) assert.equal(failed[key], 'not_checked');
  const invalid = Buffer.from('{"a":0,"a":1}');
  const out = inspect(inputs, { ...options, statusBytes: invalid, checkpointBytes: invalid, postingsBytes: invalid });
  assert.equal(out.cumulative, 'history_incomplete');
  assert.equal(out.status, 'status_unavailable');
  assert.equal(out.sequence, 'checkpoint_untrusted');
  assert.equal(out.receipt, 'ok');
});
