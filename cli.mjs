#!/usr/bin/env node
// MIT. Verification branch only, with a standalone entry point. See NOTICE.
import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { parseArgs } from 'node:util';
import {
  AMBIT_FORMAT, AMBIT_PAYLOAD_TYPE, CAVA_FORMAT, AmbitReceiptError, isReceiptDigest,
  parseReceiptJson, verifyAmbitReceipt, verifyCavaDigest,
} from './src/verify.mjs';
import { isObject, sha256 } from './src/protocol.mjs';

const help = `node cli.mjs verify FILE [--format ambit-receipt-v1] [--trust FILE] [--evidence-map FILE] [--require-hybrid]
node cli.mjs verify FILE --format file-sha256 [--digest sha256:HEX]
node cli.mjs verify FILE --format cava.receipt.v1`;

const stringOption = { type: 'string', multiple: true };
const positionedVerifyOptions = {
  format: stringOption, trust: stringOption, 'evidence-map': stringOption, digest: stringOption,
  'require-hybrid': { type: 'boolean', multiple: true },
};
const formatOptions = new Map([
  [AMBIT_FORMAT, ['trust', 'evidence-map']],
  ['file-sha256', ['digest']],
  [CAVA_FORMAT, []],
]);
const exitCodes = {
  ok: 0, invalid_signature: 1, invalid_receipt: 2, usage_error: 2, io_error: 2,
  digest_mismatch: 3, untrusted_issuer: 4, missing_evidence: 5, unknown_outcome: 6, unsupported_algorithm: 7,
};

function writeResult(write, format, code) {
  write(JSON.stringify({ format, code }));
  process.exitCode = exitCodes[code];
}

function resultCode(error) {
  return error instanceof AmbitReceiptError ? error.code : 'invalid_receipt';
}

function readLocalFile(file) {
  try { return readFileSync(file); } catch { throw new AmbitReceiptError('io_error'); }
}

function readJsonInput(file, options) {
  const bytes = readLocalFile(file);
  try { return parseReceiptJson(bytes, options); } catch { throw new AmbitReceiptError('invalid_receipt'); }
}

function loadAmbitTrust(file) {
  const bytes = readLocalFile(file);
  try { return parseReceiptJson(bytes); } catch { return undefined; }
}

const isRelativeFile = path => typeof path === 'string' && path.length > 0 && !path.includes('\0') && !isAbsolute(path);

function readEvidenceMap(file) {
  if (!file) return undefined;
  const paths = readJsonInput(file);
  if (!isObject(paths) || !Object.entries(paths).every(([ref, path]) => ref && isRelativeFile(path))) {
    throw new AmbitReceiptError('invalid_receipt');
  }
  return ref => Object.hasOwn(paths, ref) ? readLocalFile(join(dirname(file), paths[ref])) : undefined;
}

// Some other evidence file, not a damaged receipt: name the format it declares.
function declaredFormat(bytes) {
  try {
    const { payloadType, schema_version: snake, schemaVersion, schema } = parseReceiptJson(bytes);
    const name = [payloadType, snake, schemaVersion, schema].find(value => typeof value === 'string');
    return name !== AMBIT_PAYLOAD_TYPE && !formatOptions.has(name) && /^[\w./+:-]{1,120}$/.test(name) ? name : undefined;
  } catch { return undefined; }
}

function runPositionedVerify(args, write) {
  let format = AMBIT_FORMAT, parsed;
  try { parsed = parseArgs({ args, options: positionedVerifyOptions, allowPositionals: true }); }
  catch { return writeResult(write, format, 'usage_error'); }
  const { values, positionals } = parsed;
  const requested = values.format?.[0] ?? format;
  if (formatOptions.has(requested)) format = requested;
  const allowed = formatOptions.get(format);
  if (requested !== format || positionals.length !== 1 || !positionals[0]
      || Object.entries(values).some(([name, value]) => value.length !== 1 || (!value[0] && name !== 'digest')
        || (!['format', 'require-hybrid'].includes(name) && !allowed.includes(name)))) {
    return writeResult(write, format, 'usage_error');
  }

  const [file] = positionals;
  const requireHybrid = values['require-hybrid']?.[0];
  if (requireHybrid && format !== AMBIT_FORMAT) return writeResult(write, format, 'invalid_signature');
  let code, bytes;
  try {
    bytes = readLocalFile(file);
    if (format === AMBIT_FORMAT) {
      const trust = values.trust?.[0], evidenceMap = values['evidence-map']?.[0];
      code = verifyAmbitReceipt(bytes, {
        requireHybrid,
        loadTrust: trust && (() => loadAmbitTrust(trust)),
        loadEvidence: evidenceMap && (ref => readEvidenceMap(evidenceMap)(ref)),
      });
    } else if (format === CAVA_FORMAT) {
      code = verifyCavaDigest(bytes);
    } else {
      const digest = values.digest?.[0];
      if (digest === undefined) code = 'missing_evidence';
      else if (!digest.startsWith('sha256:') || !isReceiptDigest(digest.slice(7))) code = 'invalid_receipt';
      else code = digest.slice(7) === sha256(bytes) ? 'ok' : 'digest_mismatch';
    }
  } catch (error) {
    code = resultCode(error);
  }
  const other = code === 'invalid_receipt' && format === AMBIT_FORMAT && bytes && declaredFormat(bytes);
  if (other) console.error(`This file declares ${other}, which is not an ${AMBIT_FORMAT}. Use the verifier published for that format.`);
  return writeResult(write, format, code);
}

// Also accept the upstream checker's "receipt verify" invocation.
const argv = process.argv.slice(2);
if (argv[0] === 'receipt') argv.shift();
const [command, ...args] = argv;
const options = args.includes('--') ? args.slice(0, args.indexOf('--')) : args;
if (['--help', '-h'].includes(command) || (command === 'verify' && options.includes('--help'))) {
  console.log(help);
} else if (command === 'verify') {
  runPositionedVerify(args, console.log);
} else {
  writeResult(console.log, AMBIT_FORMAT, 'usage_error');
}
