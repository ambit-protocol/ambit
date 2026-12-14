// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { inspectExpectation, verifyExpectation } from '../src/expectation.mjs';
import { parseReceiptJson } from '../src/verify.mjs';

const usage = 'Usage: node tools/expect-check.mjs RECEIPT RECEIVER TRUST READBACK [GRANT] '
  + '[--query FILE [--history FILE]] [--budget FILE [--postings FILE]] '
  + '[--dispatch FILE [--status FILE [--later FILE]]] [--range FILE [--checkpoint FILE]] '
  + '[--trace FILE --anchor FILE --proof FILE]';
try {
  const names = ['query', 'history', 'budget', 'postings', 'dispatch', 'status', 'later', 'range', 'checkpoint',
    'trace', 'anchor', 'proof'];
  const options = Object.fromEntries(names.map(k => [k, { type: 'string', multiple: true }]));
  const { positionals, values } = parseArgs({ allowPositionals: true, options });
  const traceFiles = [values.trace, values.anchor, values.proof].filter(Boolean).length;
  if (![4, 5].includes(positionals.length) || (values.history && !values.query)
      || (values.postings && !values.budget) || (values.status && !values.dispatch) || (values.later && !values.status)
      || (values.checkpoint && !values.range) || (traceFiles && traceFiles !== 3)
      || Object.values(values).some(files => files.length !== 1)) throw new Error(usage);
  const [receipt, receiver, trust, readback, grant] = positionals;
  const check = Object.keys(values).length ? inspectExpectation : verifyExpectation;
  const result = check(readFileSync(receipt), readFileSync(receiver), {
    grantBytes: grant === undefined ? undefined : readFileSync(grant),
    ...Object.fromEntries(Object.entries(values).map(([key, [path]]) => [key + 'Bytes', readFileSync(path)])),
    loadTrust: () => parseReceiptJson(readFileSync(trust)),
    loadEvidence: () => readFileSync(readback),
  });
  console.log(JSON.stringify(result));
  process.exitCode = result.expectation === 'ok' && (!values.query || result.reconciliation === 'single_effect')
    && (!values.budget || result.cumulative === 'within_grant')
    && (!values.dispatch || result.status === 'valid_at_dispatch')
    && (!values.later || result.reevaluation === 'valid_at_dispatch')
    && (!values.range || result.sequence === 'included')
    && (!values.trace || result.trace_inclusion === 'included') ? 0 : 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
