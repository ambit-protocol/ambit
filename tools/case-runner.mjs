// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { sha256 } from '../src/protocol.mjs';
import { AMBIT_FORMAT, CAVA_FORMAT, parseReceiptJson, verifyAmbitReceipt, verifyCavaDigest } from '../src/verify.mjs';
import { inspectExpectation } from '../src/expectation.mjs';
import { inspectCitations, resolveCitation } from './cite-check.mjs';
import { describe } from './reasons.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const json = path => parseReceiptJson(read(path));
const encode = value => Buffer.from(JSON.stringify(value));
const fixed = 'test-vectors/ambit-receipt-v1/fixed/';
const e1 = 'test-vectors/ambit-expectation-v1/';
const c1 = 'examples/citations/';
const cases = 'test-vectors/receiver-2/';
const extended = 'test-vectors/receiver-3/';
const index = json('MANIFEST.json');
const catalog = {
  r1: json(fixed + 'manifest.json').cases,
  e1: json(e1 + 'cases.json'),
  c1: json(c1 + 'cases.json'),
  r2: json(cases + 'cases.json'),
  r3: json(extended + 'cases.json'),
  c2: json('test-vectors/citations-2/cases.json'),
};

export const ids = Object.values(catalog).flat().map(c => c.id);

// Only trusted local suite definitions select files or edits. Preserve original
// bytes unless a case explicitly asks for a derived input.
function edit(bytes, spec) {
  if (!spec.set && !spec.remove) return bytes;
  const value = parseReceiptJson(bytes);
  function change(path, replacement) {
    const keys = path.split('.');
    const last = keys.pop();
    let target = value;
    for (const key of keys) {
      if (!Object.hasOwn(target, key)) throw new Error('Missing input field ' + key);
      target = target[key];
    }
    if (replacement === undefined) delete target[last];
    else target[last] = replacement;
  }
  if (spec.remove) change(spec.remove);
  for (const [path, replacement] of Object.entries(spec.set ?? {})) change(path, replacement);
  return encode(value);
}

function citation(c, inputs) {
  const original = read(c1 + (c.kind === 'trace' ? 'trace-v0.2.json' : 'capsule-07.json'));
  inputs.parent = original;
  if (c.set) {
    const parent = parseReceiptJson(original);
    Object.assign(parent.references[0], c.set);
    inputs.parent = encode(parent);
  }
  if (c.kind === 'capsule' && !c.no_declaration) inputs.declaration = read(c1 + 'ambit-receipt-v1.md');
  const { pointer, digest } = resolveCitation(c.kind, inputs.parent, () => {
    const bytes = read(fixed + 'valid-hybrid.json');
    inputs.envelope = c.append_space ? Buffer.concat([bytes, Buffer.of(32)]) : bytes;
    return inputs.envelope;
  }, () => inputs.declaration);
  return { pointer, resolution: digest };
}

function check(suite, c, inputs) {
  if (suite === 'c2') {
    for (const [key, path] of Object.entries(c.files)) inputs[key] = read(path);
    if (c.append_space) inputs.child = Buffer.concat([inputs.child, Buffer.of(32)]);
    const parents = c.parents.map(({ type, file, result }, i) => {
      const bytes = inputs['parent_' + i] = read(file);
      const resultBytes = result ? inputs['result_' + i] = read(result) : undefined;
      return { type, bytes, resultBytes };
    });
    return inspectCitations(parents, inputs);
  }
  const ref = c.kind ? citation(c, inputs) : {};
  if (c.kind && ref.resolution !== 'ok') return { ...ref, receipt: 'not_checked' };
  const useFixed = c.kind || c.fixed || suite === 'r1';
  const issued = suite === 'r3' ? extended : cases;
  const folder = c.issued ? issued : useFixed ? fixed : e1;
  const file = c.issued ? c.issued + '.json' : c.reuse ? 'reuse.json' : c.receipt ?? 'valid-hybrid.json';
  inputs.envelope ??= read(folder + file);
  if (suite === 'r1' && c.format !== AMBIT_FORMAT) {
    if (c.reference_sha256) inputs.reference = Buffer.from(c.reference_sha256);
    if (c.require_hybrid) return { receipt: 'invalid_signature' };
    if (c.format === CAVA_FORMAT) return { receipt: verifyCavaDigest(inputs.envelope) };
    if (c.format !== 'file-sha256') throw new Error('Unsupported format');
    return { receipt: !c.reference_sha256 ? 'missing_evidence'
      : sha256(inputs.envelope) === c.reference_sha256 ? 'ok' : 'digest_mismatch' };
  }
  if (c.retained) inputs.trust = read(extended + 'retained.json');
  else if (c.trust !== null) inputs.trust = read(folder + (c.trust ?? 'trust.json'));
  const options = {
    requireHybrid: c.require_hybrid,
    loadTrust: () => inputs.trust && parseReceiptJson(inputs.trust),
    loadEvidence(key) {
      if (suite === 'r1') {
        if (!Object.hasOwn(c.evidence ?? {}, key)) return;
        inputs.readback = read(fixed + c.evidence[key]);
      } else {
        const expected = 'evidence:' + (c.issued ?? 'synthetic-refund-readback');
        if (key !== expected) return;
        const name = c.issued ? c.issued + '-readback.json' : 'refund-readback.json';
        inputs.readback = c.swap ? read(fixed + 'wrong-readback.json') : read(folder + name);
      }
      return inputs.readback;
    },
  };
  if (suite === 'r1' || suite === 'c1') return { ...ref, receipt: verifyAmbitReceipt(inputs.envelope, options) };
  const receiver = suite === 'r3' && c.issued ? extended + c.issued + '-receiver.json'
    : suite === 'e1' ? e1 + 'receiver.json'
    : cases + (c.receiver ?? (c.grant ? 'grant-receiver' : 'mapped')) + '.json';
  inputs.receiver = edit(read(receiver), c);
  for (const key of ['grant', 'query', 'history']) {
    if (c[key]) options[key + 'Bytes'] = inputs[key] = read(cases + c[key] + '.json');
  }
  if (c.grant) inputs.mapping = read('profiles/rar-refund-v1.json');
  if (suite === 'r3') {
    for (const [key, spec] of Object.entries(c.files)) {
      inputs[key] = edit(read(extended + spec.file + '.json'), spec);
      options[key + 'Bytes'] = inputs[key];
    }
    if (c.kind === 'trace') options.traceBytes = inputs.parent;
  }
  return { ...ref, ...inspectExpectation(inputs.envelope, inputs.receiver, options) };
}

export function evaluateCase(id) {
  const suite = Object.keys(catalog).find(key => catalog[key].some(c => c.id === id));
  if (!suite) throw new Error('Unknown case ' + id);
  const c = catalog[suite].find(entry => entry.id === id);
  const inputs = {};
  const result = check(suite, c, inputs);
  return { suite, c, inputs, result };
}

export function runCase(id) {
  const { suite, c, inputs, result } = evaluateCase(id);
  const format = c.parents && !inputs.child ? c.parents[0].type : c.kind ?? c.format ?? AMBIT_FORMAT;
  const revision = { trace: 'TRACE v0.2', capsule: 'Capsule -07' }[format] ?? 'r1';
  const checks = describe(result, format);
  const record = {
    id, suite, native_format: format, revision, receiver_revision: index.revision,
    native_source: c.kind ? index.sources[c.kind] : undefined,
    require_hybrid: c.require_hybrid ?? false,
    manifest_sha256: sha256(read('MANIFEST.json')), node: process.version,
    input_sha256: Object.fromEntries(Object.entries(inputs).map(([k, bytes]) => [k, sha256(bytes)])),
    applicable_checks: Object.keys(checks).filter(k => checks[k].applicable), checks,
  };
  if (result.citations) {
    record.direction = inputs.child ? 'outward' : 'inward';
    record.citations = result.citations.map(edge => ({ ...edge, source_pin: index.sources[edge.type] }));
  }
  if (inputs.receiver) record.evaluated_at = parseReceiptJson(inputs.receiver).evaluated_at;
  if (inputs.query) record.requested_window = parseReceiptJson(inputs.query);
  if (inputs.history) {
    const { from, through, complete } = parseReceiptJson(inputs.history);
    record.coverage = { from, through, complete };
  }
  if (inputs.budget) {
    record.budget = parseReceiptJson(inputs.budget);
    if (inputs.postings) {
      const { from, through, complete } = parseReceiptJson(inputs.postings);
      record.postings_coverage = { from, through, complete };
    }
    if (result.cumulative_detail) record.cumulative_detail = result.cumulative_detail;
    if (result.cumulative_reason) record.cumulative_reason = result.cumulative_reason;
  }
  if (inputs.dispatch) {
    const { approved_at, dispatch, signing } = parseReceiptJson(inputs.dispatch);
    record.event_times = { approved_at, dispatched_at: dispatch.at, signed_at: signing.at };
  }
  for (const key of ['status', 'later']) {
    if (!inputs[key]) continue;
    const { policy, evaluated_at, complete_through } = parseReceiptJson(inputs[key]);
    record[key + '_snapshot'] = { policy, evaluated_at, complete_through };
  }
  if (inputs.range) {
    const { first_seq, last_seq } = parseReceiptJson(inputs.range);
    record.claimed_range = { first_seq, last_seq };
    record.receipt_in_range = result.receipt_in_range;
    const { cll, capsule, scitt_cose } = index.sources;
    record.checkpoint_sources = { cll, capsule, scitt_cose };
  }
  return record;
}

if (import.meta.main) {
  try {
    const [id, ...extra] = process.argv.slice(2);
    if (!id || extra.length) throw new Error('Usage: node tools/case-runner.mjs CASE_ID|--all|--list');
    if (id === '--list') console.log(ids.join('\n'));
    else console.log(JSON.stringify(id === '--all' ? ids.map(runCase) : runCase(id), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
