// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ids, evaluateCase, runCase } from '../tools/case-runner.mjs';
import { sha256 } from '../src/protocol.mjs';
import { verifyExpectation } from '../src/expectation.mjs';
import { reconcile } from '../src/history.mjs';
import { mapRefundGrant } from '../src/rar.mjs';
import { checkReadback, validMapping } from '../src/readback.mjs';

const read = path => readFileSync(new URL('../test-vectors/' + path, import.meta.url));
const fixture = name => read('receiver-2/' + name + '.json');
const json = name => JSON.parse(fixture(name));
const encode = o => Buffer.from(JSON.stringify(o));

test(ids.length + ' case reports preserve layer results, effective input hashes and skipped reasons', () => {
  const manifest = JSON.parse(readFileSync(new URL('../MANIFEST.json', import.meta.url)));
  assert.equal(ids.length, manifest.suites.reduce((n, suite) => n + suite.count, 0));
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) {
    const { suite, c, result, inputs } = evaluateCase(id);
    const report = runCase(id);
    const codes = Object.fromEntries(Object.entries(report.checks).map(([k, v]) => [k, v.code]));
    assert.equal(report.receiver_revision, manifest.revision);
    assert.equal(report.input_sha256.envelope, inputs.envelope && sha256(inputs.envelope));
    for (const key of ['parent', 'resolution', 'receipt', 'authorization', 'prior_use',
      'readback_meaning', 'reconciliation', 'outcome']) {
      const check = report.checks[key];
      assert.equal(check.applicable, report.applicable_checks.includes(key), id);
      assert.match(check.sentence, /^[^.?!]+\.$/, id);
      if (['not_checked', 'history_absent', 'unsupported_grant'].includes(check.code)) {
        assert.ok(check.skip_reason, id);
      }
    }
    assert.equal(codes.parent, report.direction === 'outward' ? codes.receipt : 'not_checked');
    if (suite === 'r1') assert.equal(codes.receipt, c.expected, id);
    if (suite === 'e1') {
      assert.equal(result.expectation, c.expected, id);
      assert.equal(codes.receipt, c.r1 ?? 'ok', id);
      assert.equal(codes.readback_meaning, 'not_checked', id);
    }
    if (suite === 'c1') assert.deepEqual([codes.pointer, codes.resolution, codes.receipt], c.expected, id);
    if (suite === 'r2' || suite === 'r3') {
      assert.equal(codes.receipt, 'ok', id);
      for (const [key, expected] of Object.entries(c.expected)) {
        if (key !== 'expectation') {
          assert.ok(report.applicable_checks.includes(key), id);
          assert.match(report.checks[key].sentence, /^[^.?!]+\.$/, id);
        }
        assert.equal(key === 'expectation' ? result.expectation : codes[key], expected, id + ' ' + key);
      }
    }
  }
  assert.equal(runCase('no-replay-input').checks.prior_use.code, 'history_absent');
  const bare = runCase('bare-refund');
  for (const id of ['trace-refund', 'capsule-refund']) {
    const host = runCase(id);
    for (const key of ['envelope', 'receiver', 'trust', 'readback']) {
      assert.equal(host.input_sha256[key], bare.input_sha256[key]);
    }
  }
});

test('readback uses the exact bytes checked by r1 and withholds a mapped mismatch', () => {
  const e = name => read('ambit-expectation-v1/' + name + '.json');
  let calls = 0;
  const out = verifyExpectation(e('reuse'), fixture('account-26'), {
    loadTrust: () => JSON.parse(e('trust')),
    loadEvidence: () => ++calls === 1 ? e('refund-readback') : Buffer.from('{}'),
  });
  assert.equal(calls, 1);
  assert.equal(out.receipt, 'ok');
  assert.equal(out.expectation, 'readback_mismatch');
  assert.equal(out.readback_meaning, 'readback_mismatch');
});

test('JSON Pointer escapes, strict array indexes, missing values and exact integers', () => {
  const { action, readback_mapping: mapping } = json('mapped');
  const data = { 'a/b': [{ '~1': action.semantics.target }], amount: { value: 2500, unit: 'USD' }, status: 'refunded' };
  const check = data => checkReadback(data, mapping, action.semantics);
  mapping.target = '/a~1b/0/~01';
  assert.equal(check(encode(data)), 'ok');
  for (const value of ['02500', '25e2', [2500], null, 2501]) {
    assert.equal(check(encode({ ...data, amount: { ...data.amount, value } })), 'readback_mismatch');
  }
  for (const path of ['/a~1b/00/~01', '/a~1b/-', '/a~1b/length', '/constructor/name']) {
    mapping.target = path;
    assert.equal(check(encode(data)), 'readback_mismatch');
  }
  for (const path of ['bad', '/bad~', '/bad~3', '#/target']) {
    assert.equal(validMapping({ ...mapping, target: path }), false);
  }
  for (const invalid of ['{"a":0,"a":1}', '{"n":2.5}', '{"n":9007199254740993}', 'not JSON']) {
    assert.equal(check(Buffer.from(invalid)), 'invalid_readback');
  }
});

test('grant mapping is exact, bounded in time and independent of the presented receipt', () => {
  const grant = json('grant');
  const [entry] = grant.authorization_details;
  const { action } = json('mapped');
  const map = (bytes, t = entry.valid_from) => mapRefundGrant(bytes, action.id, t);
  assert.deepEqual(map(encode(grant)).action, action);
  assert.equal(map(encode(grant), entry.valid_from - 1).code, 'grant_out_of_time');
  assert.equal(map(encode(grant), entry.expires_at).code, 'grant_out_of_time');
  for (const token of ['2.5e3', '2500.0', '2500.0000000000001', '"2500"', '-0', '-1', '9007199254740993']) {
    assert.equal(map(Buffer.from(JSON.stringify(grant).replace('2500', token))).code, 'invalid_grant');
  }
  for (const extra of [{ operation: 'buy' }, { currency: 'XXX' }, { approver: 'reviewer-1' }, { account: '' }]) {
    assert.equal(map(encode({ authorization_details: [{ ...entry, ...extra }] })).code, 'invalid_grant');
  }
  assert.equal(map(Buffer.from(JSON.stringify(grant).replace('"amount_minor"', '"amount_minor":1,"amount_minor"'))).code,
    'invalid_grant');
});

test('coverage binds action and approval, counts resource IDs and cannot hide a known duplicate', () => {
  const query = json('query'), view = json('one');
  const check = (v, q = query) => reconcile(encode(q), encode(v), query.action_id, query.approval_id);
  for (const patch of [{ operation_id: 'other' }, { complete: 'true' }, { through: null },
    { from: query.from + 1 }, { postings: view.postings.slice(1) }, { postings: [{}] }]) {
    assert.equal(check({ ...view, ...patch }), 'history_incomplete');
  }
  for (const patch of [{ action_id: 'other' }, { approval_id: 'other' }, { attempt_ids: ['a', 'a'] }]) {
    assert.equal(check(view, { ...query, ...patch }), 'history_incomplete');
  }
  assert.equal(check({ ...json('two'), complete: false }), 'duplicate_effect');
  const prior = { attempt_id: 'earlier', posting_id: 'other', at: query.from - 1 };
  assert.equal(check({ ...view, from: prior.at, postings: [prior, ...view.postings] }), 'single_effect');
});

test('case CLI is offline, returns findings and refuses unknown case names', () => {
  const cli = fileURLToPath(new URL('../tools/case-runner.mjs', import.meta.url));
  const run = id => spawnSync(process.execPath, [cli, id], { encoding: 'utf8' });
  const report = run('retry-twice');
  assert.equal(report.status, 0);
  assert.equal(JSON.parse(report.stdout).checks.reconciliation.code, 'duplicate_effect');
  assert.equal(run('../missing').status, 2);
});

test('direct receiver CLI imports granted terms and requires a complete view when queried', () => {
  const cli = fileURLToPath(new URL('../tools/expect-check.mjs', import.meta.url));
  const path = name => fileURLToPath(new URL('../test-vectors/' + name + '.json', import.meta.url));
  const e = name => path('ambit-expectation-v1/' + name);
  const f = name => path('receiver-2/' + name);
  for (const [file, expected] of [['one', 'single_effect'], ['two', 'duplicate_effect'],
    ['short', 'history_incomplete'], [null, 'history_absent']]) {
    const proc = spawnSync(process.execPath, [cli, e('valid-hybrid'), f('grant-receiver'), e('trust'),
      e('refund-readback'), f('grant'), '--query', f('query'), ...(file ? ['--history', f(file)] : [])]);
    assert.equal(proc.status, file === 'one' ? 0 : 1, String(proc.stderr));
    const result = JSON.parse(proc.stdout);
    assert.equal(result.expectation, 'ok');
    assert.equal(result.reconciliation, expected);
  }
});
