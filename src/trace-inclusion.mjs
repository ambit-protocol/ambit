// SPDX-License-Identifier: Apache-2.0
import { inclusionRoot } from './inclusion.mjs';
import { exactFields } from './dsse.mjs';
import { isObject, sha256 } from './protocol.mjs';
import { readInput, time } from './receiver-input.mjs';
import { isReceiptDigest } from './verify.mjs';

// TRACE registry-anchor-v1 uses Unicode code point order and ASCII escapes.
// JCS (used for the parent signature) is a different encoding.
function ascii(value) {
  if (Array.isArray(value)) return '[' + value.map(ascii).join(',') + ']';
  if (isObject(value)) {
    const keys = Object.keys(value).sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
    return '{' + keys.map(k => ascii(k) + ':' + ascii(value[k])).join(',') + '}';
  }
  return JSON.stringify(value).replace(/[\x7f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}
const digest = s => typeof s === 'string' && s.startsWith('sha256:') && isReceiptDigest(s.slice(7));

// Membership only. The receiver pins the root and count independently.
export function traceInclusion(parentBytes, envelope, anchorBytes, proofBytes) {
  if (anchorBytes === undefined || proofBytes === undefined) return 'no_checkpoint';
  const claim = readInput(parentBytes), anchor = readInput(anchorBytes), proof = readInput(proofBytes);
  const bad = 'checkpoint_untrusted';
  if (claim?.eat_profile !== 'tag:agentrust-io.com,2026:trace-v0.2'
      || !Array.isArray(claim.references) || claim.references.length !== 1
      || claim.references[0]?.rel !== 'ambit-receipt-v1' || claim.references[0].digest !== 'sha256:' + sha256(envelope)
      || !exactFields(anchor, ['leaf_count', 'merkle_root']) || !time(anchor.leaf_count) || !digest(anchor.merkle_root)
      || !exactFields(proof, ['leaf_index', 'audit_path']) || !time(proof.leaf_index)
      || proof.leaf_index >= anchor.leaf_count || !Array.isArray(proof.audit_path) || !proof.audit_path.every(digest)) return bad;
  const root = inclusionRoot(Buffer.from(ascii(claim)), proof.leaf_index, anchor.leaf_count,
    proof.audit_path.map(d => d.slice(7)));
  return root && 'sha256:' + root.toString('hex') === anchor.merkle_root ? 'included' : bad;
}
