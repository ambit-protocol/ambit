// MIT. Generator-only subset of strict-json.mjs. See NOTICE.
export const DEPTH_LIMIT = 64;

export class InputError extends Error {
  constructor(status, reason) {
    super(reason);
    this.name = 'InputError';
    this.status = status;
    this.reason = reason;
  }
}

const syntax = () => { throw new InputError('invalid_input', 'syntax'); };
const limit = () => { throw new InputError('evaluation_failure', 'limit_exceeded'); };

export function scalarString(value) {
  if (typeof value !== 'string') return false;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(++i);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
    } else if (code >= 0xdc00 && code <= 0xdfff) return false;
  }
  return true;
}

export function canonicalBytes(value) {
  function encode(item, depth) {
    if (item === null) return 'null';
    if (typeof item === 'boolean') return item ? 'true' : 'false';
    if (typeof item === 'string') {
      if (!scalarString(item)) syntax();
      return JSON.stringify(item);
    }
    if (typeof item === 'number') {
      if (!Number.isSafeInteger(item)) throw new InputError('unsupported_profile', 'numeric_domain');
      return Object.is(item, -0) ? '0' : JSON.stringify(item);
    }
    if (!item || typeof item !== 'object') syntax();
    if (depth + 1 > DEPTH_LIMIT) limit();
    if (Array.isArray(item)) return `[${item.map(child => encode(child, depth + 1)).join(',')}]`;
    const members = Object.keys(item).sort().map(key => {
      if (!scalarString(key)) syntax();
      return `${JSON.stringify(key)}:${encode(item[key], depth + 1)}`;
    });
    return `{${members.join(',')}}`;
  }
  return Buffer.from(encode(value, 0), 'utf8');
}
