// MIT. Adapted for a standalone CLI and a pinned manifest. See NOTICE.
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const cli = fileURLToPath(new URL('../../cli.mjs', import.meta.url));
const root = fileURLToPath(new URL('.', import.meta.url));
const fixed = join(root, 'fixed');
const options = process.argv.slice(2);
const separator = options.indexOf('--');
const positional = separator < 0 ? options : options.slice(0, separator);
const [command, ...prefix] = separator < 0 ? [process.execPath, cli] : options.slice(separator + 1);
assert(positional.length <= 1 && command, 'usage: check.mjs [directory] [-- command [args...]]');
const directory = positional.length ? resolve(positional[0]) : fixed;
const digest = data => createHash('sha256').update(data).digest('hex');
const sums = readdirSync(fixed).sort().map(name => {
  const hash = digest(readFileSync(join(fixed, name)));
  return hash + '  fixed/' + name + '\n';
}).join('');
assert.equal(sums, readFileSync(join(root, 'SHA256SUMS'), 'utf8'), 'fixed vector bytes changed');
const expected = readFileSync(join(fixed, 'manifest.json'));
assert.deepEqual(readFileSync(join(directory, 'manifest.json')), expected, 'manifest differs from fixed cases');
const manifest = JSON.parse(expected);
assert.equal(manifest.profile, 'ambit-receipt-v1');
assert.equal(manifest.cases.length, 37);
assert.equal(new Set(manifest.cases.map(v => v.id)).size, 37);

const exits = {
  ok: 0,
  invalid_signature: 1,
  invalid_receipt: 2,
  digest_mismatch: 3,
  untrusted_issuer: 4,
  missing_evidence: 5,
  unknown_outcome: 6,
};
// The published index always describes fixed bytes, even during a fresh-key run.
const index = readFileSync(join(root, 'MANIFEST.json'));
assert.equal(digest(index), '1109862c8ff7508b182e0924c617166fa8377db50c7e4c990fa61e18bd072e4d',
  'fixed r1 manifest bytes changed');
assert.deepEqual(JSON.parse(index), {
  profile: manifest.profile,
  revision: 'r1',
  sha256sums: digest(sums),
  cases: manifest.cases.map(v => ({
    id: v.id, file: 'fixed/' + v.receipt, sha256: digest(readFileSync(join(fixed, v.receipt))),
    format: v.format, expected: v.expected, exit_code: exits[v.expected],
  })),
}, 'public vector index differs from fixed inputs or exit table');

const temporary = mkdtempSync(join(tmpdir(), 'receipt-check-'));
const mapFile = join(temporary, 'evidence-map.json');
try {
  for (const vector of manifest.cases) {
    const args = [...prefix, 'verify', join(directory, vector.receipt), '--format', vector.format];
    if (vector.trust) args.push('--trust', join(directory, vector.trust));
    if (vector.require_hybrid) args.push('--require-hybrid');
    if (vector.reference_sha256) args.push('--digest', `sha256:${vector.reference_sha256}`);
    if (Object.keys(vector.evidence ?? {}).length) {
      const map = Object.fromEntries(
        Object.entries(vector.evidence).map(([ref, file], index) => {
          const local = 'readback-' + index + '.bin';
          writeFileSync(join(temporary, local), readFileSync(join(directory, file)));
          return [ref, local];
        }),
      );
      writeFileSync(mapFile, JSON.stringify(map));
      args.push('--evidence-map', mapFile);
    }
    const result = spawnSync(command, args, { encoding: 'utf8', timeout: 10_000 });
    assert.ifError(result.error);
    assert.equal(result.status, exits[vector.expected], `${vector.id}: ${result.stdout}${result.stderr}`);
    assert.equal(result.stderr, '', vector.id);
    assert.equal(result.stdout, JSON.stringify({ format: vector.format, code: vector.expected }) + '\n', vector.id);
    console.log(`${vector.id}: ${vector.expected} (exit ${result.status})`);
  }
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
console.log('All 37 vectors matched the expected results and exit codes.');
