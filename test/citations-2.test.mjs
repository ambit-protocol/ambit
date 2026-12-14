// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { evaluateCase, runCase } from '../tools/case-runner.mjs';
import { checkOutward, inspectCitations } from '../tools/cite-check.mjs';
import { sha256 } from '../src/protocol.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const folder = 'test-vectors/citations-2/';
const json = file => JSON.parse(readFileSync(join(root, file)));
const encode = obj => Buffer.from(JSON.stringify(obj));
const pins = json('MANIFEST.json').sources;
const triplet = edge => [edge.pointer, edge.digest, edge.child];

test('c2 checks every edge, process result and shared receiver decision', t => {
  const dir = mkdtempSync(join(tmpdir(), 'ambit-c2-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const { id, parents, files, expected } of json(folder + 'cases.json')) {
    const { inputs } = evaluateCase(id);
    const { checks, citations, cumulative_detail: detail, input_sha256: hashes } = runCase(id);
    assert.equal(checks.receipt.code, expected.receipt, id);
    assert.deepEqual(citations.map(triplet), expected.citations, id);
    assert.deepEqual(['pointer', 'digest', 'child'].map(k => checks[k].code), expected.citations[0], id);
    const child = join(dir, 'child');
    writeFileSync(child, inputs.child ?? inputs.envelope);
    for (const [i, { type, file, result }] of parents.entries()) {
      const edge = citations[i];
      assert.equal(edge.parent_sha256, hashes['parent_' + i], id);
      assert.equal(edge.child_sha256, hashes.child ?? hashes.envelope, id);
      if (edge.native_result) {
        assert.equal(edge.native_result.sha, pins[type], id);
        assert.equal(sha256(readFileSync(join(root, result))), hashes['result_' + i], id);
      }
      const args = files.child ? ['outward', type, file, files.trust, child, ...(result ? [result] : [])]
        : [type, file, child, files.readback];
      const proc = spawnSync(process.execPath, ['tools/cite-check.mjs', ...args], { cwd: root, encoding: 'utf8' });
      assert.equal(proc.stderr, '', id);
      assert.equal(proc.status, expected.exit, id);
      const cli = JSON.parse(proc.stdout);
      assert.deepEqual(triplet(cli), expected.citations[i], id);
      if (files.child) {
        assert.equal(cli.receipt, expected.receipt, id);
        assert.equal(cli.sentence, edge.sentence, id);
      }
      if (edge.child === 'child_not_checked') {
        assert.match(checks.child.skip_reason, /Ambit did not check the child's own signature/);
      }
    }
    if (parents.length > 1) {
      assert.notEqual(citations[0].parent_sha256, citations[1].parent_sha256);
      assert.equal(citations[0].child_sha256, citations[1].child_sha256);
      for (const key of ['authorization', 'reconciliation', 'cumulative']) {
        assert.equal(checks[key].code, expected[key], id);
      }
      assert.equal(detail.prior_postings, expected.prior_postings, id);
      assert.equal(detail.total_minor, expected.total_minor, id);
    }
  }
});

test('native controls isolate signature rejection from body validity and pointer agreement', () => {
  const raw = name => json(folder + 'native/' + name + '.raw.json');
  assert.equal(raw('X-AT-bad-child').error, 'InvalidSignature');
  const capsule = raw('X-AC-bad-child');
  assert.equal(capsule.body.ok, true);
  assert.equal(capsule.envelope.ok, false);
  assert.equal(capsule.envelope.signature_checked, true);
  assert.equal(capsule.envelope.findings[0].code, 'envelope_signature_invalid');
  assert.ok(raw('X-TA-bad-child').trusted_key_thumbprint);
  assert.equal(raw('X-CA-bad-child').envelope.ok, true);
  for (const prefix of ['X-AC-', 'X-AT-']) {
    for (const suffix of ['ok', 'changed-bytes', 'bad-child']) {
      const { inputs } = evaluateCase(prefix + suffix);
      const report = JSON.parse(inputs.result_0);
      const native = raw(prefix + suffix);
      assert.equal(report.input_sha256, sha256(inputs.child));
      const accepted = prefix === 'X-AT-' ? !!native.trusted_key_thumbprint
        : native.body.ok && native.envelope.ok && native.envelope.signature_checked
          && native.envelope.public_key === native.pinned_public_key;
      assert.equal(report.result, accepted ? 'verified' : 'invalid');
    }
  }
});

test('malformed, cross-type or incomplete detached results cannot authorize a child', () => {
  const { inputs: i } = evaluateCase('X-AT-ok');
  const original = JSON.parse(i.result_0);
  const check = (resultBytes, parent = i.parent_0, childBytes = i.child) =>
    checkOutward('trace', parent, { trustBytes: i.trust, childBytes, resultBytes });
  for (const key of Object.keys(original)) {
    assert.equal(check(encode({ ...original, [key]: undefined })).child, 'child_not_checked', key);
  }
  for (const patch of [{ sha: ' ' }, { time: -1 }, { time: 'today' }, { type: 'capsule' },
    { verifier: 'foreign' }, { result: 'NOT_CHECKED' }, { input_sha256: 'bad' }, { extra: 1 }]) {
    assert.equal(check(encode({ ...original, ...patch })).child, 'child_not_checked');
  }
  const version = { ...original, sha: undefined, version: '1.0' };
  assert.equal(check(encode(version)).child, 'child_verified');
  assert.equal(check(encode({ ...version, version: ' ' })).child, 'child_not_checked');
  for (const data of ['null', '{', '{"time":0,' + JSON.stringify(original).slice(1)]) {
    assert.equal(check(Buffer.from(data)).child, 'child_not_checked');
  }
  const parent = JSON.parse(i.parent_0);
  parent.signatures[0].sig = '';
  const failed = check(i.result_0, encode(parent));
  assert.equal(failed.receipt, 'invalid_signature');
  assert.deepEqual(triplet(failed), ['not_checked', 'not_checked', 'child_not_checked']);
});

test('shared observations keep edge-local native results and scoped posting identities', () => {
  const { inputs: i } = evaluateCase('X-AT-shared');
  const parents = [0, 1].map(k => ({ type: 'trace', bytes: i['parent_' + k], resultBytes: i['result_' + k] }));
  const one = inspectCitations(parents.slice(0, 1), i);
  const both = inspectCitations(parents.toReversed(), i);
  assert.equal(one.reconciliation, both.reconciliation);
  assert.deepEqual(one.cumulative_detail, both.cumulative_detail);
  const prior = JSON.parse(i.postings);
  prior.postings[1].posting_id = 'another';
  const distinct = inspectCitations(parents, { ...i, postings: encode(prior) });
  assert.equal(distinct.cumulative, 'cumulative_over_grant');
  assert.equal(distinct.cumulative_detail.total_minor, '10300');
  parents[1].resultBytes = undefined;
  const mixed = inspectCitations(parents, i);
  assert.deepEqual(mixed.citations.map(c => c.child), ['child_verified', 'child_not_checked']);
  assert.equal(mixed.cumulative_detail, undefined);
});
