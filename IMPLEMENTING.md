# Implementing Receipt v1 independently

Use the [profile](profiles/ambit-receipt-v1.md), [schema](profiles/ambit-receipt-v1.schema.json),
[refund template](profiles/synthetic-refund-v1.md) and [vector data](test-vectors/ambit-receipt-v1/).
No reference implementation or generator is needed. This is a tamper-evident record of
one action on connected tool paths. A successful check does not establish permission,
freshness, actual execution or the truth of a readback.

## Exact claim for revision r1

“Passes ambit-receipt-v1 fixed CLI suite r1” requires **37/37** cases, including
every negative and historical case. Run a general verifier on the supplied inputs.
Do not branch on fixture names, IDs or expected values. Report the implementation
revision, runtime and crypto versions, suite revision and digest, pass count and
any differences. A skip, timeout, unsupported suite, different output or different
process status fails the claim. This finite test does not certify all profile behavior.

From `test-vectors/ambit-receipt-v1/`, pin these exact bytes by SHA-256 before running.

| File | SHA-256 |
| --- | --- |
| [MANIFEST.json](test-vectors/ambit-receipt-v1/MANIFEST.json) | `1109862c8ff7508b182e0924c617166fa8377db50c7e4c990fa61e18bd072e4d` |
| [SHA256SUMS](test-vectors/ambit-receipt-v1/SHA256SUMS) | `81c5cba5b0ba0aecd07dab17b2e007b09a72360cf280682177b4de4071ce18bd` |
| [fixed/manifest.json](test-vectors/ambit-receipt-v1/fixed/manifest.json) | `b53c7a1156b3baef73fefdc37491c404a12cd83dd81a1777f15b0a35e321f770` |

Check all 41 files against SHA256SUMS, including trust, readbacks and the input
manifest. Join the two case lists one-to-one by unique `id`. The outer index gives
the receipt `file` relative to this vector directory, SHA-256 of its exact bytes,
`format`, `expected` result and `exit_code`. The inner manifest resolves all
filenames relative to **fixed/**. Require matching receipt, format and result.
Keep bytes intact, including duplicate names, whitespace and final newlines.
Changes to pins or expectations require a new revision.

## Runner contract

For each case, start one process from the invoking directory with this argument list.
Use absolute paths for FILE, TRUST and MAP. Do not invoke a shell or pass expectations.

```text
COMMAND [PREFIX_ARGS...] verify FILE --format FORMAT [--trust TRUST] [--require-hybrid] [--digest sha256:HEX] [--evidence-map MAP]
```

Use `receipt` as FILE. Supply flags only for present `trust`, true `require_hybrid`,
present `reference_sha256` (prefix it with `sha256:`) and nonempty `evidence`,
respectively. MAP is a local UTF-8 JSON object from opaque evidence ref to a
relative path resolved from MAP's parent directory. A runner may write the
inner evidence object next to the inputs in a disposable copy, or rebase its paths
to a temporary map directory. Never fetch a ref or infer missing inputs.

Within 10 seconds return exactly one compact UTF-8 line, fields in this order,
with one LF and empty stderr. For example, the first case returns
`{"format":"ambit-receipt-v1","code":"ok"}` and status 0. Echo the requested
format even on failure. Match each row's code and numeric exit independently.

| Result | Exit |
| --- | ---: |
| ok | 0 |
| invalid_signature | 1 |
| invalid_receipt | 2 |
| digest_mismatch | 3 |
| untrusted_issuer | 4 |
| missing_evidence | 5 |
| unknown_outcome | 6 |
| unsupported_algorithm | 7 |

No r1 case expects exit 7. Usage and I/O failures cannot stand in for a receipt result.
An optional harness is available from the project root.

```sh
node test-vectors/ambit-receipt-v1/check.mjs -- ./my-verifier
node test-vectors/ambit-receipt-v1/check.mjs -- python3 ./my-verifier.py
```

Omit `-- COMMAND ...` to exercise the bundled CLI. An optional fresh input directory
before `--` exercises new keys and matching case definitions separately from r1.

## Verification order

1. Select only the requested mode. For v1, use strict UTF-8 and a parser that rejects
   duplicate names before conversion to a map. Apply the profile's size, depth,
   Unicode and integer limits. Check closed claims and canonical Base64 by round trip.
   Compare canonical payload bytes exactly. Sort by UTF-16 units without normalizing
   strings. Keep monetary strings intact. Separate signer errors from claim errors.
2. Match the protected signer list and envelope entries by index. Enforce distinct
   key IDs, signature lengths and allowed order. A hybrid requirement excludes
   single keys. Find exactly one receiver binding for issuer, synthetic flag, exact
   path and ordered keys. Verify each DER SPKI's type and SHA-256 key ID.
3. Construct the profile's DSSEv1 pre-authentication bytes using **byte** lengths.
   Verify every listed signature on those bytes using pure Ed25519 and/or pure
   ML-DSA-65 with empty context. Never downgrade. Check signatures before digests.
4. Hash canonical JSON containing only `semantics` and `tool_path`. For observed
   outcomes hash raw mapped readback bytes. Follow the [result order](profiles/ambit-receipt-v1.md#verification-results)
   for mismatch, explicit unknown and absent evidence. Check authorization and
   readback meaning independently under receiver policy.
5. For either explicit historical mode reject a hybrid requirement first. In
   `file-sha256` compare raw bytes against the external digest. In `cava.receipt.v1`
   remove only the top-level `receipt_hash`, recursively sort keys and hash compact
   UTF-8 JSON (array order retained, no trailing newline for this encoding).
   The r1 CAVA sample recomputes to `59e3706ebb3ea44cc5887fcd6a39a4f65d846c068f0bf9346389739629dba1ce`.
   Historical successes establish digest agreement only. Never retry a failed
   v1 envelope as a historical file.

## Separate optional claim for expectation v1

“Passes ambit-expectation-v1 receiver suite e1” requires **36/36** matching
pairs of r1 and [expectation](profiles/ambit-expectation-v1.md) results.
The r1 claim above remains independent. Report the suite revision, count,
implementation, runtime, differences and SHA-256 of the root
[MANIFEST.json](MANIFEST.json), pinned here to
`51f39f39cb597b6a9515add4993372304c1ab025299c882322b65f91a301eab5`.
Verify input hashes relative to the project root. Skips fail the claim.

Start each [case](test-vectors/ambit-expectation-v1/cases.json) with a fresh
copy of `receiver.json` from that directory. Delete the top-level key named
by `remove`, then assign each `set` value at its dot-separated object path.
Use `receipt` (default `valid-hybrid.json`), `trust.json` and
`refund-readback.json` in the same directory. For `swap` use r1's
`fixed/wrong-readback.json`. Supply the bytes independently of case IDs
and answers. Compare the r1 code with `r1` (default `ok`) and the separate
profile result with `expected`. No verifier may key decisions on vector
names. The example CLI returns 0 for expectation success, 1 for any other
result and 2 on usage or file errors.

The [15 citation examples](examples/citations/README.md) exercise a separate
adapter. They make no parent conformance claim. Run both additional suites
with `node --test test/receiver.test.mjs`. Neither suite changes the r1 CLI.

## Receiver case reports

The e1 verdict pairs are unchanged. The expectation CLI also emits
`readback_meaning` and `readback_reason`. All 36 e1 cases have
`not_checked` for meaning. In `r1-failure` verification stopped at r1.
The other 35 supply no mapping. Retain each reason with its result.

Run `node tools/case-runner.mjs --all` or replace `--all` with one case ID.
The report covers r1, e1, c1, the [30 r2 cases](test-vectors/receiver-2/cases.json), the [30 r3 cases](test-vectors/receiver-3/cases.json) and the [17 c2 cases](test-vectors/citations-2/cases.json).
Use the fixed CLI suite for the r1 conformance claim. The case runner adds
context and does not test process exit codes. Unknown IDs and invocation errors
return 2. Report production returns 0 even for negative findings.

To implement r2 independently, use the [receiver profile](profiles/receiver-cases.md)
and check the input pins in the root manifest. Never use the expected answers
to select a result. Require all 30 cases with r1 `ok` and each specified
`expected` field. `expectation` denotes the combined profile code from
`verifyExpectation`. The report splits it into authorization, prior use and
readback meaning. Reconciliation is independent.

1. Start with the e1 envelope, trust and readback and r2 `mapped.json`.
   `reuse` selects e1 `reuse.json`. `issued` selects the named r2 envelope,
   its matching `-readback.json` and r2 `trust.json`. `fixed` or `kind`
   selects the USD 73 r1 fixed control. With `kind`, first resolve the
   [c1 reference](examples/citations/README.md). Stop on a resolution failure.
2. A `grant` selects the r2 grant and `grant-receiver.json`. A named
   `receiver` overrides the receiver file. `query` and `history` select
   independent r2 inputs. Append `.json` to each stem. Apply `remove` then
   `set` on dot-separated receiver paths, including nested keys. For edits
   encode compact UTF-8 JSON in existing member order with no final newline.
   Keep all other inputs byte-for-byte. SHA-256 covers effective input bytes,
   including any reference edits or whitespace changes. Hash the historical
   reference value as ASCII hex when present.
3. Record native format and revision, suite, root manifest digest, input hashes,
   runtime, policy, applicable checks and separate codes. Include a single
   bounded sentence per check and the reason for every skip. A missing parent
   makes that check inapplicable. A present parent still requires its own
   verifier. Never infer a parent verdict from pointer syntax or resolution.
   Keep unsupported, absent and contradicted evidence distinct. Use the
   [wording and native mapping notes](profiles/receiver-cases.md#native-paths-and-reporting).

For local input files use
`node tools/expect-check.mjs RECEIPT RECEIVER TRUST READBACK [GRANT] [--query FILE [--history FILE]]`.
With `--query` the extended output also reports `authorization`, `prior_use`
and `reconciliation`. Exit 0 then requires both expectation `ok` and
`single_effect`. The programmatic equivalent is `inspectExpectation` in
`src/expectation.mjs` with `loadTrust`, `loadEvidence` and optional
`grantBytes`, `queryBytes` and `historyBytes`. Use receiver-controlled
files and never resolve paths from an untrusted record.

## Receiver revision r3

For the separate claim “Passes Ambit receiver suite r3”, require **30/30**
[cases](test-vectors/receiver-3/cases.json) under the [r3 rules](profiles/receiver-3.md).
Verify the root manifest pin above and its input hashes. Require r1 `ok`
and every listed `expected` code, including any later evaluation. Report
revision, runtime, manifest hash, count and differences. Skips fail the claim.
This suite makes no claim of native parent, witness service or log conformance.

Start with the e1 hybrid control, e1 trust and readback and r2 `mapped.json`.
For `issued`, use the r3 stem for the receipt, append `-receiver` and
`-readback` for the associated files and use r3 trust. For `retained`,
use r3 `retained.json` as trust. For `kind: trace`, follow the r2 citation
procedure with r2 `cited.json` and the resolved r1 control. Use the entire
parent as the membership claim. Each `files` key names a separate input.
Resolve its `file` stem in `test-vectors/receiver-3/`, append `.json`, then
apply the r2 edit procedure to that file alone. Array path components are
zero-based. Record hashes of effective bytes and preserve the original
inputs. No verifier should receive the expected answers.

Use `inspectExpectation` with the existing callbacks. Add the desired
option names below followed by `Bytes` (for example, `dispatchBytes`).
For the direct CLI, prefix each name with `--` and give a local filename.
Options can be combined. With no options the original e1 interface remains.

| Request | Additional inputs | Additional requirement for direct CLI exit 0 |
| --- | --- | --- |
| `budget` | `postings` | `cumulative` is `within_grant` |
| `dispatch` | `status`, optionally `later` with that snapshot | `status` and any requested `reevaluation` are `valid_at_dispatch` |
| `range` | `checkpoint` | `sequence` is `included` |
| `trace` | both `anchor` and `proof` required | `trace_inclusion` is `included` |

Omit postings, status or checkpoint with the corresponding request to
report absence. Exit 0 also requires e1 success and any r2 query success.
Exit 1 reports an unmet check and 2 indicates invocation or file errors.
The [examples](test-vectors/receiver-3/README.md) show direct commands.
The case runner keeps its report-production exit convention.

## Citation adapter c2

This optional receiver adapter preserves r1 and the c1 entry points. Report
c2 separately. A complete c2 run matches all 17 [cases](test-vectors/citations-2/cases.json),
including the per-edge CLI exits and any accounting fields. Verify the root
manifest and its input hashes. Record runtime, implementation, counts and
differences. A skipped check required by the vectors fails the run. An expected
`child_not_checked` is a tested result. This run makes no native conformance claim.

### Outward check

```text
node tools/cite-check.mjs outward trace|capsule PARENT TRUST CHILD [RESULT]
```

Use local receiver-selected files. The programmatic entry point is
`checkOutward(type, parentBytes, { trustBytes, childBytes, resultBytes })`
in [cite-check.mjs](tools/cite-check.mjs). Preserve the r1 result in `receipt`.
Report `pointer`, `digest` and `child` independently. Exit 0 requires
`child_verified`. Other findings return 1 and usage or file errors return 2.

1. Run r1 with the receiver's trust settings. The signed payload already
   contains `outcome.evidence.ref` and `sha256`. Leave the envelope unchanged.
   Resolve only when r1 requests evidence after checking signatures and the
   action fingerprint. Otherwise pointer and digest are `not_checked`.
2. Match the opaque ref exactly under the selected local relation below.
   A mismatch gives `malformed` and leaves the digest unchecked. Do not derive
   paths, executables, pins or accepted policy from a record.
3. Hash the complete supplied file as bytes. Do not parse and reserialize it.
   r1 compares the lower-case SHA-256 with the protected digest. Preserve
   `digest_mismatch` even if a native verifier accepts the changed file.
   A valid pointer with unavailable bytes gives `unresolved` in the byte API.
4. Only after both checks return `ok`, validate the detached result and
   compare its input digest to the same bytes. The receiver authenticates
   the report source and checks the verifier build, key policy, context and
   freshness independently. The report carries no Ambit signature.

| Type | Opaque ref | Exact digest input | Native verifier identifier |
| --- | --- | --- | --- |
| `trace` | `evidence:T` | TRACE v0.2 record file | `agentrust_trace.verify_record` |
| `capsule` | `evidence:C` | Binary producer COSE_Sign1 envelope | `agent_action_capsule.producer_envelope.verify_producer_envelope` |

These are local bindings. For Capsule, the native check also needs the
independently checked body and expected producer key. A Capsule ID or a body
hash cannot substitute for the envelope digest.

Example [detached result](test-vectors/citations-2/native/X-AT-bad-child.result.json) follows.

```json
{
  "type": "trace",
  "verifier": "agentrust_trace.verify_record",
  "sha": "9cf7c2e1463f7f436a975684bcb81691544078f2",
  "input_sha256": "52b2381a05f0484239358608aab9603090bdf844f0b61ebeb7bbeac118122738",
  "result": "invalid",
  "time": 1797257071
}
```

Use strict UTF-8 JSON with the r1 parser limits, unique keys, no additional
fields and minimal safe integer tokens. Supply either `sha` (40 or 64 lower-case
hex digits) or `version` (a nonblank string). Require the selected type and
verifier, a 64-character lower-case hex `input_sha256`, `verified` or `invalid`
and the nonnegative Unix time of verification in seconds. Keep raw diagnostics
separately. The receipt time, native evaluation clock and capture time may differ.

| Condition, in order | Child code |
| --- | --- |
| Pointer or digest failed, report omitted, malformed or wrong verifier | `child_not_checked` with the reason. For omission say “Ambit did not check the child's own signature because the receiver supplied no native result.” |
| Well-formed report for a different digest, regardless of its verdict | `child_result_unbound` |
| Matching native rejection | `child_invalid` |
| Matching native acceptance | `child_verified` |

### Replay and shared children

For each c2 case load `files` and each `parents[].file` and optional
`parents[].result` relative to the repository root. Append one byte 0x20 to
`child` for `append_space`. Never pass `expected` to a checker. A `child` file
selects outward mode. Otherwise apply c1 to each listed parent and the common
Ambit `envelope`, using the listed trust, readback and any declaration. Inward
child codes remain r1 codes. Native parent controls are separate.

The runner returns every edge in `citations` in input order. Compare each
`[pointer, digest, child]` to the corresponding expected triplet. Run the
citation CLI per edge for `expected.exit`. The top-level check summaries for
pointer, digest and child describe the first edge. Inspect all entries for
a shared child. The case runner's exit code still describes report production.

Use `inspectCitations(parents, inputs)` within one receiver trust context.
Each parent supplies `type`, `bytes` and optional `resultBytes`. Keep one child
snapshot and retain each parent's hash and findings. For outward accounting
require verified children and the same issuer, synthetic scope, action
(including occurrence), authority and decision across parents. Use separate
views for different actions even when evidence bytes coincide. For inward
references check the common Ambit envelope once after successful resolution.
Never copy a positive finding to an unresolved edge.

With `receiver`, run the r2 query and r3 budget once per action. Count
distinct posting IDs within the requested operation and window. Deduplicate
prior postings within the case and grant, then add the current action once.
In `X-shared` and `X-AT-shared` two observations of one posting yield
`single_effect`. One prior posting of 1,500 observed twice plus the current
7,300 totals 8,800. The `-two` controls show `duplicate_effect` for two IDs.
The budget still evaluates the current request once. It does not measure
actual settlement of those postings.

### Native fixture capture

The [native directory](test-vectors/citations-2/native/) pairs raw diagnostics
with detached reports. `X-AT-bad-child` raises `InvalidSignature`.
`X-AC-bad-child` passes the body check and fails the producer signature.
The changed-byte controls preserve TRACE JSON validity and invalidate COSE
framing. `X-TA-bad-child` and `X-CA-bad-child` use reissued, valid native
parents over the fixed invalid r1 child. The shared Capsule parent uses
the same body and producer envelope as `X-AC-ok`.

Normal replay uses only Node built-ins. For an independent recapture use an
existing Python environment with the pinned TRACE, Capsule and scitt-cose
sources and their dependencies. Check the actual source revisions against
the manifest first. The helper copies those labels and does not discover
revisions. Set `PEERS` to the directory containing those checkouts.

```sh
out=$(mktemp -d)
PYTHONPATH="$PEERS/trace-spec/src:$PEERS/agent-action-capsule/python:$PEERS/scitt-cose" python3 -B test-vectors/citations-2/capture.py "$out"
```

Compare raw records and result fields except the new capture time. TRACE
uses the fixed evaluation instant 1797246982 and the example key or
independent reissued-parent key. Capsule checks the body, envelope signature
and pinned producer key. No network lookup or native executable is selected
by the child.
