// MIT excerpts modified for offline verification. See NOTICE and PROVENANCE.md.
import { isObject } from './protocol.mjs';

export function exactFields(value, fields) {
  return isObject(value) && Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
}

export function pae(type, data) {
  return Buffer.concat([Buffer.from(`DSSEv1 ${Buffer.byteLength(type)} ${type} ${data.length} `), data]);
}
