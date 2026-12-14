// SPDX-License-Identifier: Apache-2.0
import { createHash, createPublicKey, verify } from 'node:crypto';
import { inclusionRoot } from './inclusion.mjs';
import { exactFields } from './dsse.mjs';
import { canonicalJson, sha256 } from './protocol.mjs';
import { readInput, ref, time } from './receiver-input.mjs';
import { isReceiptDigest } from './verify.mjs';

const hex = s => Buffer.from(s, 'hex');
const hash = (...parts) => createHash('sha256').update(Buffer.concat(parts)).digest();
const leaf = digest => hash(Buffer.of(0), hex(digest));

// Fold a complete CLL range in postorder. Only the input digests and a
// logarithmic stack are needed. MMR positions count interior nodes too.
function commitment(digests) {
  let index = 0, size = 0;
  function fold(count) {
    if (count === 1) {
      size++;
      return leaf(digests[index++]);
    }
    const left = fold(count / 2), right = fold(count / 2);
    const position = Buffer.alloc(8);
    position.writeBigUInt64BE(BigInt(++size));
    return hash(position, left, right);
  }
  const peaks = [];
  while (index < digests.length) peaks.push(fold(2 ** Math.floor(Math.log2(digests.length - index))));
  const root = peaks.reduceRight((right, left) => hash(right, left));
  return { peaks, size, root: root.toString('hex') };
}

// Encode only the fixed COSE structures of the supported CLL/Capsule subset.
// Comparing every octet also rejects extra headers, attached witness payloads
// and alternative proof encodings. Map insertion order is wire order.
function header(major, n) {
  if (n < 24) return Buffer.of(major + n);
  if (n <= 255) return Buffer.of(major + 24, n);
  if (n > 65535) throw new RangeError('Unsupported CBOR length');
  return Buffer.of(major + 25, n >> 8, n & 255);
}
function cbor(value) {
  if (value === null) return Buffer.of(0xf6);
  if (typeof value === 'number') return value < 0 ? header(32, -1 - value) : header(0, value);
  if (typeof value === 'string' || Buffer.isBuffer(value)) {
    const buf = Buffer.from(value);
    return Buffer.concat([header(typeof value === 'string' ? 96 : 64, buf.length), buf]);
  }
  if (Array.isArray(value)) return Buffer.concat([header(128, value.length), ...value.map(cbor)]);
  return Buffer.concat([header(160, value.size), ...[...value].flatMap(([k, v]) => [cbor(k), cbor(v)])]);
}

function sign1(wire, pin, headers, unprotected, payload, detached = false) {
  const protectedBytes = cbor(headers);
  const signature = wire.subarray(-64);
  const expected = cbor([protectedBytes, unprotected, detached ? null : payload, signature]);
  if (signature.length !== 64 || wire[0] !== 0xd2 || !wire.subarray(1).equals(expected)) return false;
  const key = createPublicKey({ format: 'jwk', key: {
    kty: 'OKP', crv: 'Ed25519', x: hex(pin).toString('base64url'),
  } });
  return verify(null, cbor(['Signature1', protectedBytes, Buffer.alloc(0), payload]), key, signature);
}

function trusted(pin, cp, digests, path) {
  if (!exactFields(pin, ['log_id', 'log_key', 'witness_url', 'witness_key', 'checkpoint_sha256', 'first_seq', 'last_seq', 'presented'])
      || !ref(pin.log_id) || !isReceiptDigest(pin.log_key) || !isReceiptDigest(pin.witness_key)
      || pin.log_key === pin.witness_key || !ref(pin.witness_url) || !pin.witness_url.startsWith('https://')
      || !time(pin.first_seq) || !time(pin.last_seq) || pin.first_seq < 1 || pin.last_seq < pin.first_seq
      || !exactFields(cp, ['log_id', 'mmr_size', 'root', 'prev_size', 'prev_root', 'key_id', 'timestamp', 'cose', 'witnesses'])
      || cp.log_id !== pin.log_id || cp.key_id !== pin.log_key || cp.prev_size !== 0 || cp.prev_root !== ''
      || !ref(cp.cose) || !ref(cp.timestamp) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(cp.timestamp)
      || new Date(cp.timestamp).toISOString() !== cp.timestamp.replace('Z', '.000Z')
      || !Array.isArray(cp.witnesses) || cp.witnesses.length !== 1
      || !Array.isArray(digests) || digests.length < pin.last_seq || !digests.every(isReceiptDigest)) return false;
  const wire = Buffer.from(cp.cose, 'base64url');
  if (wire.toString('base64url') !== cp.cose || sha256(wire) !== pin.checkpoint_sha256) return false;
  const { peaks, size, root } = commitment(digests);
  if (size !== cp.mmr_size || root !== cp.root) return false;
  const claims = cbor(new Map([
    ['kind', 'cll-checkpoint'], ['log_size', size], ['issued_at', cp.timestamp],
    ['prev_size', 0], ['commitment', cbor(peaks)], ['prev_commitment', Buffer.alloc(0)],
  ]));
  const headers = new Map([
    [3, 'application/cll-checkpoint+cbor'], [15, new Map([[1, cp.log_id], [2, cp.log_id]])],
    [4, hex(pin.log_key)], [1, -8],
  ]);
  if (!sign1(wire, pin.log_key, headers, new Map(), claims)) return false;

  // Capsule's cll WitnessRecord binds the double hash of the verified
  // checkpoint projection. Rebuild its RFC 9162 root and detached COSE proof.
  const { cose, witnesses, ...fields } = cp;
  const entry = sha256(hex(sha256(canonicalJson({ v: 1, kind: 'mmr_checkpoint', ...fields }))));
  const [w] = witnesses;
  if (!exactFields(w, ['ts_url', 'entry_hash', 'receipt_b64', 'leaf_index', 'tree_size'])
      || w.ts_url !== pin.witness_url || w.entry_hash !== entry || !ref(w.receipt_b64)
      || !time(w.tree_size) || w.tree_size > 65535) return false;
  const witnessRoot = inclusionRoot(hex(entry), w.leaf_index, w.tree_size, path);
  if (!witnessRoot) return false;
  const receipt = Buffer.from(w.receipt_b64, 'base64');
  const proof = new Map([[396, new Map([[-1, [cbor([w.tree_size, w.leaf_index, path.map(hex)])]]])]]);
  return receipt.toString('base64') === w.receipt_b64
    && sign1(receipt, pin.witness_key, new Map([[395, 1], [1, -8]]), proof, witnessRoot, true);
}

export function checkSequence(envelope, rangeBytes, checkpointBytes) {
  if (checkpointBytes === undefined) return { sequence: 'no_checkpoint' };
  const pin = readInput(rangeBytes), evidence = readInput(checkpointBytes);
  const failure = { sequence: 'checkpoint_untrusted' };
  if (!exactFields(evidence, ['checkpoint', 'body_digests', 'witness_path'])) return failure;
  const { checkpoint, body_digests, witness_path } = evidence;
  try {
    if (!trusted(pin, checkpoint, body_digests, witness_path)) return failure;
  } catch { return failure; }
  const { presented } = pin;
  if (!Array.isArray(presented) || !presented.every(isReceiptDigest)) return failure;
  const expected = body_digests.slice(pin.first_seq - 1, pin.last_seq);
  const member = expected.includes(sha256(envelope));
  let sequence = 'included';
  if (!member || expected.length !== presented.length) sequence = 'gap_detected';
  else if (expected.some((d, i) => d !== presented[i])) {
    const sorted = [...presented].sort();
    sequence = expected.sort().every((d, i) => d === sorted[i]) ? 'reordered' : 'gap_detected';
  }
  return { sequence, receipt_in_range: member };
}
