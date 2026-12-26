// MIT. Verification-only scenarios adapted to fixed inputs. See NOTICE.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { canonicalJson, sha256 } from '../src/protocol.mjs';

const cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
const profile = 'ambit-receipt-v1';
const putJson = (path, data) => writeFileSync(path, JSON.stringify(data));
const getJson = path => JSON.parse(readFileSync(path));

function temporaryDirectory(t) {
  const directory = mkdtempSync(join(tmpdir(), 'receipt-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function run(directory, args) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd: directory, encoding: 'utf8', timeout: 10_000,
  });
  assert.ifError(result.error);
  return result;
}

function expectResult(result, status, code, { format = profile } = {}) {
  assert.equal(result.status, status, result.stderr || result.stdout);
  const expected = { format, code };
  assert.equal(result.stdout, JSON.stringify(expected) + '\n');
  assert.equal(result.stderr, '');
}

const vectors = fileURLToPath(new URL('../test-vectors/ambit-receipt-v1/', import.meta.url));
const fixed = join(vectors, 'fixed');

test('verification checks claims and signature structure before trust and checks trust before evidence', t => {
  const directory = temporaryDirectory(t);
  const file = join(directory, 'receipt.json');
  const trustFile = join(directory, 'trust.json');
  const missing = join(directory, 'unreadable.json');
  const receipt = getJson(join(fixed, 'valid-ed25519.json'));
  const verify = ['verify', file];
  const trust = getJson(join(fixed, 'trust.json'));

  writeFileSync(file, Buffer.concat([Buffer.of(0xef, 0xbb, 0xbf), Buffer.from(JSON.stringify(receipt))]));
  expectResult(run(directory, [...verify, '--trust', missing]), 2, 'invalid_receipt');
  putJson(file, { ...receipt, signatures: [] });
  expectResult(run(directory, [...verify, '--trust', missing]), 1, 'invalid_signature');
  const wrongSpki = generateKeyPairSync('x25519').publicKey.export({ type: 'spki', format: 'der' });
  const keyid = sha256(wrongSpki);
  const body = JSON.parse(Buffer.from(receipt.payload, 'base64'));
  body.signers[0].keyid = keyid;
  putJson(file, {
    ...receipt, payload: Buffer.from(canonicalJson(body)).toString('base64'),
    signatures: [{ ...receipt.signatures[0], keyid }],
  });
  putJson(trustFile, { ...trust, bindings: [{
    ...trust.bindings[0], keys: [{ algorithm: 'Ed25519', keyid, public_key: wrongSpki.toString('base64') }],
  }] });
  expectResult(run(directory, [...verify, '--trust', trustFile]), 4, 'untrusted_issuer');
  putJson(file, { signatures: receipt.signatures, payload: receipt.payload, payloadType: receipt.payloadType });
  putJson(trustFile, { ...trust, bindings: [...trust.bindings, ...trust.bindings] });
  expectResult(run(directory, [...verify, '--trust', trustFile, '--evidence-map', missing]), 4, 'untrusted_issuer');
  writeFileSync(trustFile, '{');
  expectResult(run(directory, [...verify, '--trust', trustFile]), 4, 'untrusted_issuer');
  expectResult(run(directory, [...verify, '--trust', missing]), 2, 'io_error');
  putJson(trustFile, trust);
  expectResult(run(directory, [...verify, '--trust', trustFile, '--evidence-map', missing]), 2, 'io_error');
  expectResult(run(directory, [...verify, '--trust', trustFile, '--evidence-map', join(vectors, 'evidence-map.json')]), 0, 'ok');
});

test('new command options reject conflicts and duplicate arguments', t => {
  const directory = temporaryDirectory(t);
  for (const args of [
    ['verify', 'a', '--file', 'b'],
    ['verify', 'a', '--trust', 'b', '--trust', 'c'],
    ['verify', 'a', '--keys', 'b'],
    ['verify', 'a', '--require-hybrid', '--require-hybrid'],
    ['verify', 'a', 'b'],
    ['verify', 'a', '--format', 'unrecognized'],
    ['emit', '--synthetic', 'refund', '--input', 'b', '--out', 'c'],
    ['emit', '--synthetic', 'refund', '--out', 'a', '--out', 'b'],
    ['emit', '--synthetic', 'refund', '--out', 'a', '--signature', 'Ed25519'],
  ]) expectResult(run(directory, args), 2, 'usage_error');
  expectResult(run(directory, ['verify', 'a', '--format', 'file-sha256', '--trust', 'b']), 2, 'usage_error',
    { format: 'file-sha256' });
  expectResult(run(directory, ['verify', 'a', '--format', 'cava.receipt.v1', '--digest', 'b']), 2, 'usage_error',
    { format: 'cava.receipt.v1' });
  assert.deepEqual(readdirSync(directory), []);
});

test('historical modes reject malformed digests and enforce hybrid policy', t => {
  const directory = temporaryDirectory(t);
  const file = join(directory, 'historical.json');
  putJson(file, { schema_version: 'cava.receipt.v1', receipt_hash: 'bad' });
  expectResult(run(directory, ['verify', file, '--format', 'cava.receipt.v1']), 2, 'invalid_receipt',
    { format: 'cava.receipt.v1' });
  expectResult(run(directory, ['verify', file, '--format', 'cava.receipt.v1', '--require-hybrid']), 1, 'invalid_signature',
    { format: 'cava.receipt.v1' });
  expectResult(run(directory, ['verify', file, '--format', 'file-sha256', '--digest', 'bad']), 2, 'invalid_receipt',
    { format: 'file-sha256' });
});

test('receipt limits and canonical numeric spellings are enforced before trust', t => {
  const directory = temporaryDirectory(t);
  const file = join(directory, 'receipt.json');
  const envelope = getJson(join(fixed, 'valid-ed25519.json'));
  const payload = Buffer.from(envelope.payload, 'base64').toString('utf8');
  for (const value of ['-0', '1.1', '1e1', '9007199254740992', '['.repeat(65) + ']'.repeat(65)]) {
    const changed = payload.replace('"7300"', value);
    assert.notEqual(changed, payload);
    putJson(file, { ...envelope, payload: Buffer.from(changed).toString('base64') });
    expectResult(run(directory, ['verify', file]), 2, 'invalid_receipt');
  }
  const bytes = JSON.stringify(envelope);
  const padding = ' '.repeat(1024 * 1024 - Buffer.byteLength(bytes));
  writeFileSync(file, bytes + padding);
  expectResult(run(directory, ['verify', file]), 4, 'untrusted_issuer');
  writeFileSync(file, bytes + padding + ' ');
  expectResult(run(directory, ['verify', file]), 2, 'invalid_receipt');
});

test('issuer trust and evidence map paths come from the receiver', t => {
  const directory = temporaryDirectory(t);
  const map = join(directory, 'map.json');
  const args = ['verify', join(fixed, 'valid-hybrid.json'), '--trust', join(fixed, 'trust.json'), '--evidence-map', map];
  const ref = 'evidence:synthetic-refund-readback';
  putJson(map, { [ref]: join(fixed, 'refund-readback.json') });
  expectResult(run(directory, args), 2, 'invalid_receipt');
  putJson(map, { [ref]: 'absent.json' });
  expectResult(run(directory, args), 2, 'io_error');
  putJson(map, {});
  expectResult(run(directory, args), 5, 'missing_evidence');
});

test('the profile, schema and fixed receipt agree on identifiers', () => {
  const schema = getJson(join(vectors, '../../profiles/', profile + '.schema.json'));
  const envelope = getJson(join(fixed, 'valid-hybrid.json'));
  assert.equal(schema.properties.payloadType.const, envelope.payloadType);
  assert.equal(schema.$defs.payload.properties.profile.const, profile);
  assert.equal(schema.$defs.trust.properties.profile.const, getJson(join(fixed, 'trust.json')).profile);
});

test('fresh keys reproduce the fixed manifest and every CLI result', t => {
  const out = join(temporaryDirectory(t), 'fresh');
  for (const script of ['generate.mjs', 'check.mjs']) {
    const result = spawnSync(process.execPath, [join(vectors, script), out], { encoding: 'utf8', timeout: 60_000 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
  }
});

test('a file in another declared format keeps its result and names that format on stderr', t => {
  const file = join(temporaryDirectory(t), 'evidence.json');
  const receipt = getJson(join(fixed, 'valid-ed25519.json'));
  for (const [data, name] of [
    [{ schema_version: 'example.evidence.v2', records: [] }, 'example.evidence.v2'],
    [{ schemaVersion: 'example.evidence.v3' }, 'example.evidence.v3'],
    [{ ...receipt, payloadType: 'application/vnd.example.log+json' }, 'application/vnd.example.log+json'],
  ]) {
    putJson(file, data);
    const result = run(tmpdir(), ['verify', file]);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, JSON.stringify({ format: profile, code: 'invalid_receipt' }) + '\n');
    assert.ok(result.stderr.startsWith(`This file declares ${name}, `), result.stderr);
  }
  for (const data of [{ schema: 'two words' }, { schema: 'a\u001b[31m' }, { schema: 'x'.repeat(121) }, [], null, { ...receipt, extra: 1 }]) {
    putJson(file, data);
    expectResult(run(tmpdir(), ['verify', file]), 2, 'invalid_receipt');
  }
});
