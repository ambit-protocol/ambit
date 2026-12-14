// MIT excerpts modified for offline verification. See NOTICE and PROVENANCE.md.
import { createPublicKey, verify } from 'node:crypto';
import { sha256 } from './protocol.mjs';

export const receiptAlgorithms = [
  {
    alg: 'Ed25519', type: 'ed25519', publicBytes: 44, signatureBytes: 64,
    spkiPrefix: Buffer.from('302a300506032b6570032100', 'hex'),
  },
  {
    alg: 'ML-DSA-65', type: 'ml-dsa-65', publicBytes: 1974, signatureBytes: 3309,
    spkiPrefix: Buffer.from('308207b2300b0609608648016503040312038207a100', 'hex'),
  },
];

export function supportsHybridReceipts() {
  const [nodeMajor, nodeMinor] = process.versions.node.split('.').map(Number);
  const [sslMajor, sslMinor] = (process.versions.openssl || '').split('.').map(Number);
  return (nodeMajor > 24 || (nodeMajor === 24 && nodeMinor >= 6))
    && (sslMajor > 3 || (sslMajor === 3 && sslMinor >= 5));
}

export function decodeReceiptBase64(value, size) {
  if (typeof value !== 'string' || value.length === 0
      || (size !== undefined && value.length !== 4 * Math.ceil(size / 3))) return null;
  const bytes = Buffer.from(value, 'base64');
  return (size === undefined || bytes.length === size) && bytes.toString('base64') === value ? bytes : null;
}

export function pinnedReceiptSpki(value, keyid, { publicBytes }) {
  const der = decodeReceiptBase64(value, publicBytes);
  return der && sha256(der) === keyid ? der : null;
}

export function importReceiptPublicKey(der, { type }) {
  const key = createPublicKey({ key: der, format: 'der', type: 'spki' });
  return key.asymmetricKeyType === type && key.export({ format: 'der', type: 'spki' }).equals(der) ? key : null;
}

export function verifyReceiptSignature(message, key, signature) {
  return verify(null, message, key, signature);
}
