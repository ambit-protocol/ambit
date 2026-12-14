// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { exactFields } from '../src/dsse.mjs';
import { sha256 } from '../src/protocol.mjs';
import { AMBIT_FORMAT, isReceiptDigest, parseReceiptJson, verifyAmbitReceipt } from '../src/verify.mjs';

const examples = new URL('../examples/citations/', import.meta.url);
const fixed = new URL('../test-vectors/ambit-receipt-v1/fixed/', import.meta.url);
const declarationPin = '3077228203fba48cacb7708208ffc790fadf0ce08a5a6f7ac677c3987d65c148';
const nonempty = s => typeof s === 'string' && s.length > 0;
const result = (pointer, digest = 'not_checked', child = 'not_checked') => ({ pointer, digest, child });

// Resolve independently of parent authentication. A parent never supplies a path.
export function resolveCitation(kind, parentBytes, loadEnvelope, loadDeclaration) {
  let parent;
  try { parent = parseReceiptJson(parentBytes, { profileLimits: true }); }
  catch { return result('malformed'); }
  if (!Array.isArray(parent?.references) || parent.references.length !== 1) return result('malformed');
  const [ref] = parent.references;
  let expected;
  if (kind === 'trace') {
    if (parent.eat_profile !== 'tag:agentrust-io.com,2026:trace-v0.2'
        || !exactFields(ref, ['rel', 'id', 'resolver', 'digest']) || ref.rel !== AMBIT_FORMAT
        || !nonempty(ref.id) || !nonempty(ref.resolver) || !nonempty(ref.digest)
        || !ref.digest.startsWith('sha256:') || !isReceiptDigest(ref.digest.slice(7))) return result('malformed');
    if (ref.resolver !== 'test-resolver' || ref.id !== 'refund-001') return result('ok', 'unresolved');
    expected = ref.digest.slice(7);
  } else if (kind === 'capsule') {
    if (parent.spec_version !== 'draft-mih-scitt-agent-action-capsule-05' || parent.format_version !== '4'
        || !exactFields(ref, ['type', 'digest_alg', 'digest']) || !Object.values(ref).every(nonempty)) {
      return result('malformed');
    }
    if (ref.type !== AMBIT_FORMAT || sha256(loadDeclaration?.() ?? Buffer.alloc(0)) !== declarationPin) {
      return result('ok', 'reference_type_unresolved');
    }
    if (ref.digest_alg !== 'SHA-256' || !isReceiptDigest(ref.digest)) return result('malformed');
    expected = ref.digest;
  } else return result('malformed');

  return result('ok', sha256(loadEnvelope()) === expected ? 'ok' : 'digest_mismatch');
}

export function checkCitation(kind, parentBytes, {
  declaration = new URL('ambit-receipt-v1.md', examples),
  envelope = new URL('valid-hybrid.json', fixed),
  readback = new URL('refund-readback.json', fixed),
} = {}) {
  let bytes;
  const resolved = resolveCitation(kind, parentBytes, () => (bytes = readFileSync(envelope)), () => {
    if (!declaration) return;
    try { return readFileSync(declaration); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  });
  if (resolved.digest !== 'ok') return resolved;
  const child = verifyAmbitReceipt(bytes, {
    loadTrust: () => parseReceiptJson(readFileSync(new URL('trust.json', fixed))),
    loadEvidence: ref => ref === 'evidence:synthetic-refund-readback' ? readFileSync(readback) : undefined,
  });
  return result('ok', 'ok', child);
}

if (import.meta.main) {
  const [kind, ...args] = process.argv.slice(2);
  const skip = kind === 'capsule' && args.at(-1) === '--no-declaration';
  if (skip) args.pop();
  if (!['trace', 'capsule'].includes(kind) || args.length > 3 || args.some(arg => arg.startsWith('--'))) {
    console.error('Usage: node tools/cite-check.mjs trace|capsule [PARENT [ENVELOPE [READBACK]]] [--no-declaration]');
    process.exitCode = 2;
  } else {
    const [parent = new URL(kind === 'trace' ? 'trace-v0.2.json' : 'capsule-07.json', examples), envelope, readback] = args;
    try {
      const out = checkCitation(kind, readFileSync(parent), { envelope, readback, declaration: skip ? null : undefined });
      console.log(JSON.stringify(out));
      const info = ['unresolved', 'reference_type_unresolved'].includes(out.digest);
      process.exitCode = info || out.child === 'ok' ? 0 : 1;
    } catch (error) {
      console.error(error.message);
      process.exitCode = 2;
    }
  }
}
