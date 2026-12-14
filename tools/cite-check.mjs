// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { exactFields } from '../src/dsse.mjs';
import { canonicalJson, sha256 } from '../src/protocol.mjs';
import { inspectExpectation } from '../src/expectation.mjs';
import { readInput, time } from '../src/receiver-input.mjs';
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

// Local receiver policy for the signed r1 outcome.evidence.ref. Neither the
// receipt nor a detached result selects executable code or a file to open.
const relations = new Map([
  ['trace', { ref: 'evidence:T', verifier: 'agentrust_trace.verify_record' }],
  ['capsule', { ref: 'evidence:C', verifier: 'agent_action_capsule.producer_envelope.verify_producer_envelope' }],
]);

function validResult(report, type) {
  const revision = Object.hasOwn(report ?? {}, 'sha') ? 'sha' : 'version';
  return exactFields(report, ['type', 'verifier', revision, 'input_sha256', 'result', 'time'])
    && report.type === type && report.verifier === relations.get(type).verifier
    && (revision === 'sha' ? typeof report.sha === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(report.sha)
      : typeof report.version === 'string' && report.version.trim().length > 0)
    && isReceiptDigest(report.input_sha256) && ['verified', 'invalid'].includes(report.result)
    && time(report.time);
}

export function checkOutward(type, parentBytes, { trustBytes, childBytes, resultBytes }) {
  const policy = relations.get(type);
  let ref;
  // r1 calls loadEvidence only after signature, claims and fingerprint checks.
  const receipt = verifyAmbitReceipt(parentBytes, {
    loadTrust: () => readInput(trustBytes),
    loadEvidence(key) {
      ref = key;
      if (key === policy?.ref) return childBytes;
    },
  });
  const pointer = !ref ? 'not_checked' : ref === policy?.ref ? 'ok' : 'malformed';
  const digest = pointer !== 'ok' ? 'not_checked' : receipt === 'missing_evidence' ? 'unresolved' : receipt;
  const edge = { type, ref, receipt, pointer, digest };
  if (childBytes !== undefined) edge.child_sha256 = sha256(childBytes);
  const skip = reason => ({ ...edge, child: 'child_not_checked',
    sentence: "Ambit did not check the child's own signature because " + reason + '.' });
  if (digest !== 'ok') return skip('the reference did not resolve to matching bytes');
  if (resultBytes === undefined) return skip('the receiver supplied no native result');
  const report = readInput(resultBytes);
  if (!validResult(report, type)) return skip('the native result was malformed or for another verifier');
  edge.native_result = report;
  if (report.input_sha256 !== edge.child_sha256) {
    return { ...edge, child: 'child_result_unbound', sentence: 'The native result covers a different input digest.' };
  }
  return report.result === 'verified'
    ? { ...edge, child: 'child_verified', sentence: 'The supplied native result accepts this child at the matching digest.' }
    : { ...edge, child: 'child_invalid', sentence: 'The supplied native result rejects this child at the matching digest.' };
}

// One receiver context and one child snapshot. Keep every edge, but run the
// operation query and grant calculation once, regardless of the parent count.
export function inspectCitations(parents, inputs) {
  const { trust, readback, declaration, receiver, query, history, budget, postings } = inputs;
  const envelope = inputs.child === undefined ? inputs.envelope : parents[0].bytes;
  const options = {
    loadTrust: () => readInput(trust),
    loadEvidence: key => key === 'evidence:synthetic-refund-readback' ? readback : undefined,
    queryBytes: query, historyBytes: history, budgetBytes: budget, postingsBytes: postings,
  };
  const inspect = () => receiver ? inspectExpectation(envelope, receiver, options)
    : { receipt: verifyAmbitReceipt(envelope, options) };
  if (inputs.child !== undefined) {
    const citations = parents.map(({ type, bytes, resultBytes }) => ({
      parent_sha256: sha256(bytes),
      ...checkOutward(type, bytes, { trustBytes: trust, childBytes: inputs.child, resultBytes }),
    }));
    const [first] = citations;
    if (!receiver || citations.some(edge => edge.child !== 'child_verified')) {
      return { receipt: first.receipt, citations };
    }
    // Two different actions may cite the same bytes. Never merge them by digest.
    const identities = parents.map(({ bytes }) => {
      const { action, authority, decision, issuer, synthetic } = readInput(Buffer.from(readInput(bytes).payload, 'base64'));
      return canonicalJson({ action, authority, decision, issuer, synthetic });
    });
    if (new Set(identities).size !== 1) throw new Error('Different actions require separate receiver views');
    options.loadEvidence = key => key === first.ref ? inputs.child : undefined;
    return { ...inspect(), citations };
  }
  const citations = parents.map(({ type, bytes }) => ({
    type, parent_sha256: sha256(bytes), child_sha256: sha256(envelope),
    ...resolveCitation(type, bytes, () => envelope, () => declaration),
  }));
  const checked = citations.some(edge => edge.digest === 'ok') ? inspect() : { receipt: 'not_checked' };
  for (const edge of citations) if (edge.digest === 'ok') edge.child = checked.receipt;
  return { ...checked, citations };
}

if (import.meta.main && process.argv[2] === 'outward') {
  try {
    const args = process.argv.slice(3);
    const [type, parent, trust, child, report] = args;
    if (!relations.has(type) || ![4, 5].includes(args.length) || args.some(arg => arg.startsWith('--'))) {
      throw new Error('Usage: node tools/cite-check.mjs outward trace|capsule PARENT TRUST CHILD [RESULT]');
    }
    const out = checkOutward(type, readFileSync(parent), {
      trustBytes: readFileSync(trust), childBytes: readFileSync(child),
      resultBytes: report === undefined ? undefined : readFileSync(report),
    });
    console.log(JSON.stringify(out));
    process.exitCode = out.child === 'child_verified' ? 0 : 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
} else if (import.meta.main) {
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
