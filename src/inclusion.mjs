// SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { time } from './receiver-input.mjs';
import { isReceiptDigest } from './verify.mjs';

// RFC 9162 §2.1.3.2. Use arithmetic division for safe indices above 32 bits.
export function inclusionRoot(leafBytes, index, count, path) {
  if (!time(index) || !time(count) || index >= count || !Array.isArray(path)
      || path.length > 53 || !path.every(isReceiptDigest)) return null;
  let node = createHash('sha256').update(Buffer.of(0)).update(leafBytes).digest();
  let last = count - 1;
  for (const step of path) {
    if (!last) return null;
    const sibling = Buffer.from(step, 'hex');
    const right = index % 2 || index === last;
    node = createHash('sha256').update(Buffer.of(1))
      .update(right ? sibling : node).update(right ? node : sibling).digest();
    while (index === last && index > 0 && index % 2 === 0) {
      index /= 2;
      last /= 2;
    }
    index = Math.floor(index / 2);
    last = Math.floor(last / 2);
  }
  return last ? null : node;
}
