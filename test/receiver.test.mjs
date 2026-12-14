// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkCitation } from '../tools/cite-check.mjs';
import { sha256 } from '../src/protocol.mjs';
import { verifyExpectation } from '../src/expectation.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const local = path => join(root, path);
const read = file => JSON.parse(readFileSync(file));
const input = local('test-vectors/ambit-expectation-v1');
const examples = local('examples/citations');
const fixed = local('test-vectors/ambit-receipt-v1/fixed');
const manifest = read(local('MANIFEST.json'));

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'ambit-receiver-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function run(id, tool, args, expected, status) {
  const proc = spawnSync(process.execPath, [local('tools/' + tool), ...args], { encoding: 'utf8', timeout: 10000 });
  assert.ifError(proc.error);
  assert.equal(proc.status, status, id + ' ' + proc.stderr + proc.stdout);
  assert.equal(proc.stderr, '', id);
  assert.deepEqual(JSON.parse(proc.stdout), expected, id);
}

test('suite input pins and case counts', () => {
  for (const [path, digest] of Object.entries(manifest.sha256)) {
    assert.equal(sha256(readFileSync(local(path))), digest, path);
  }
  for (const suite of manifest.suites) {
    const data = read(local(suite.file));
    const cases = data.cases ?? data;
    assert.equal(cases.length, suite.count);
    assert.equal(new Set(cases.map(c => c.id)).size, suite.count);
  }
});

const unchecked = {
  readback_meaning: 'not_checked',
  readback_reason: 'Readback meaning was not checked because the receiver supplied no mapping.',
};
const failed = { ...unchecked, readback_reason: 'Readback meaning was not checked because the receipt did not verify.' };
const expectations = read(join(input, 'cases.json'));
test(expectations.length + ' expectation vectors with independent r1 results', t => {
  const receiver = join(scratch(t), 'receiver.json');
  for (const c of expectations) {
    const data = read(join(input, 'receiver.json'));
    if (c.remove) delete data[c.remove];
    for (const [path, value] of Object.entries(c.set ?? {})) {
      const keys = path.split('.');
      const last = keys.pop();
      const target = keys.reduce((obj, name) => obj[name], data);
      target[last] = value;
    }
    writeFileSync(receiver, JSON.stringify(data));
    run(c.id, 'expect-check.mjs', [
      join(input, c.receipt ?? 'valid-hybrid.json'), receiver, join(input, 'trust.json'),
      c.swap ? join(fixed, 'wrong-readback.json') : join(input, 'refund-readback.json'),
    ], { receipt: c.r1 ?? 'ok', expectation: c.expected, ...(c.swap ? failed : unchecked) }, c.expected === 'ok' ? 0 : 1);
  }
});

test('duplicate receiver names fail and an untrusted receipt cannot pass expectation', () => {
  const bytes = readFileSync(join(input, 'valid-hybrid.json'));
  const receiver = readFileSync(join(input, 'receiver.json'), 'utf8');
  const options = {
    loadTrust: () => read(join(input, 'trust.json')),
    loadEvidence: () => readFileSync(join(input, 'refund-readback.json')),
  };
  const duplicate = receiver.replace('{', '{"evaluated_at":0,');
  assert.deepEqual(verifyExpectation(bytes, Buffer.from(duplicate), options),
    { receipt: 'ok', expectation: 'invalid_expectation', readback_meaning: 'not_checked',
      readback_reason: 'Readback meaning was not checked because the expected terms or mapping were unavailable or invalid.' });
  assert.deepEqual(verifyExpectation(bytes, Buffer.from(receiver)),
    { receipt: 'untrusted_issuer', expectation: 'not_checked', ...failed });
});

const citations = read(join(examples, 'cases.json'));
test(citations.length + ' citation vectors with separate pointer, digest and child results', t => {
  const dir = scratch(t);
  const file = join(dir, 'parent.json');
  const envelope = join(dir, 'envelope.json');
  const original = readFileSync(join(fixed, 'valid-hybrid.json'));
  for (const c of citations) {
    const parent = read(join(examples, c.kind === 'trace' ? 'trace-v0.2.json' : 'capsule-07.json'));
    Object.assign(parent.references[0], c.set);
    writeFileSync(file, JSON.stringify(parent));
    writeFileSync(envelope, c.append_space ? Buffer.concat([original, Buffer.of(0x20)]) : original);
    const args = [c.kind, file, envelope, join(fixed, c.swap ? 'wrong-readback.json' : 'refund-readback.json')];
    if (c.no_declaration) args.push('--no-declaration');
    const [pointer, digest, child] = c.expected;
    run(c.id, 'cite-check.mjs', args, { pointer, digest, child }, c.exit);
  }
});

test('an unavailable or altered declaration leaves the reference unresolved before opening any child', t => {
  const declaration = join(scratch(t), 'declaration.md');
  const parent = readFileSync(join(examples, 'capsule-07.json'));
  const check = () => assert.deepEqual(checkCitation('capsule', parent, { declaration, envelope: 'absent' }),
    { pointer: 'ok', digest: 'reference_type_unresolved', child: 'not_checked' });
  check();
  writeFileSync(declaration, readFileSync(join(examples, 'ambit-receipt-v1.md'), 'utf8') + ' ');
  check();
});
