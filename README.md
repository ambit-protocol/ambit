# ambit

An agent says it sent the refund. Ambit lets the receiver check, without asking the agent: was this the action that was approved, how many times did it take effect, and what was known when it was sent?

It runs offline, has no dependencies and needs no account. This is a draft, and the name is provisional until trademark clearance is finished.

Ambit is the receiver’s check for one effectful agent action, such as a refund. Check a tamper-evident receipt directly or resolve it from a TRACE record or Capsule. Compare the action with independent approval records, inspect the bound readback and count postings in a supplied resource history. Each finding has its own scope.

## Run offline

Use Node.js 24.22.0 with Ed25519 and ML-DSA-65 support, as in [CI](.github/workflows/conformance.yml). The verifier and tests use Node.js built-ins. No install, account or network access is needed to run them.

```sh
node --run test
```

The equivalent npm command is `npm test`. This checks the [37 fixed cases](test-vectors/ambit-receipt-v1/fixed/manifest.json), repeats them with fresh keys, runs CLI and input tests, and checks 36 e1, 15 c1, 30 r2, 30 r3 and 17 c2 cases (165 cases in all). See the [suite index](MANIFEST.json) and [separate conformance claims](IMPLEMENTING.md). For just the fixed set, run `node test-vectors/ambit-receipt-v1/check.mjs`.

## Boundaries

Ambit is an embeddable receipt verification profile. These boundaries describe local tests at the [pinned revisions](MANIFEST.json). The T, C and P case IDs below identify native comparison probes, outside the Ambit runner.

| Evidence source | Checks to reuse |
| --- | --- |
| TRACE | Use PIC to authenticate exact call authorization and independent observations. Keep delegation ancestry, stream gaps, retry evidence and revocation bundle freshness with TRACE (`amount`, `T-observer`, `T-delegation`, `T-gap`, `T-retry`, `T-freshness`). A receiver comparison can run as a PIC transition predicate. |
| Agent Action Capsule and companions | Use producer and reviewer checks, selective disclosure, bilateral evidence and settlement records (`C-reviewer`, `C-disclosure`, `C-bilateral`). Reuse rotation history, CLL witness proofs and pre-dispatch reservations (`C-rotation`, `C-witness`, `C-reserve`). |
| Prismor | Leave device capture, normalization, redaction and local trail diagnostics with the recorder (`P-normalize`, `P-redact`, `P-order`, `P-tail`, `P-resign`). |

Generic tamper detection and exact call binding overlap with existing tools. Keep r1 compatibility (`changed-amount`, `valid-hybrid`) and defer additional signature suites and log formats. The synthetic refund mapping and first-checkpoint adapter are optional. Ambit runs no log service, enforces no spending limit at dispatch and cannot prevent retries or establish settlement.

## Ambit's own surface

Ambit specifies three decisions a receiver can reproduce across carriers.

1. **Which occurrence did the approval cover, and what did the resource report?** Check occurrence, terms, reviewer scope and prior use separately from readback. In `reused-call` the approval belongs to another run even though the readback matches. In `B11-outsider` the reviewer lacks authority. Adding a mapping changes `unmapped-26` from `not_checked` to `readback_mismatch` in `mapped-26`. The outcome in `no-rail` remains `not_established`.
2. **How many effects are visible, and what fits the grant?** Count distinct resource posting IDs over covered attempts (`retry-once`, `retry-twice`). Total prior postings once per case and grant, then add the current action once (`grant-repeated`, `grant-second`). Two citations of one child preserve both paths without adding a second charge (`X-shared`). Missing coverage limits the conclusion (`retry-short`, `grant-partial`).
3. **What was known at dispatch, and what did a later disclosure change?** Check each hop and pinned key (`status-middle`). Keep the original `valid_at_dispatch` alongside the later `key_revoked_before_signing` in `status-compromise`. Independent time evidence matters in `status-issuer-clock`.

The receiver authenticates approvals, grant terms, mappings, history coverage, clocks, key pins and snapshots. Keep the per-check codes, sentences and skip reasons. A valid parent can cite an invalid child in either direction (`X-TA-bad-child`, `X-AT-bad-child`, `X-AC-bad-child`).

**Hosting option.** TRACE could host Ambit as a named profile with its own rules, result codes, [case suite](MANIFEST.json) and [conformance claim](IMPLEMENTING.md#exact-claim-for-revision-r1). Keep the receiver reports separate from TRACE verification and the 37-case r1 CLI claim separate from optional suites. Preserve equivalent checks for `bare-refund`, `trace-refund` and `capsule-refund`. This is a proposal.

## Four problems to reproduce

All inputs are synthetic. These technical references describe problem patterns, including a proposal and a sample limitation. The dates are issue opening dates.

| Public pattern and opening date | Run from this directory | Receiver finding | What remains open |
| --- | --- | --- | --- |
| [Agents SDK #5413](https://github.com/openai/openai-agents-python/issues/5413) · 2026-10-24 | `node tools/case-runner.mjs reused-call` | `approval_not_bound` because run B reuses run A’s local call ID. | The application must associate each approval with its original run. |
| [MCP #3394](https://github.com/modelcontextprotocol/modelcontextprotocol/issues/3394) · 2026-09-27 | `node tools/case-runner.mjs retry-twice` | `duplicate_effect` because a lost response and retry leave two distinct postings. | The receiver cannot prevent re-execution or see beyond the supplied history. |
| [Agentic Commerce Protocol #325](https://github.com/agentic-commerce-protocol/agentic-commerce-protocol/issues/325) · 2026-11-10 | `node tools/case-runner.mjs changed-checkout` | `expectation_mismatch` because the approved USD 25 order became USD 29. | The receiver cannot establish buyer intent or what the buyer saw. |
| [AP2 #327](https://github.com/google-agentic-commerce/AP2/issues/327) · 2026-08-10 | `node tools/case-runner.mjs no-rail` | `not_established` because the success claim has only an issuer-generated confirmation. | Neither settlement nor its failure follows from the receipt. |

See the [case guide](test-vectors/receiver-2/README.md) and [receiver rules](profiles/receiver-cases.md). To compare one posting returned twice, two postings and a missing ledger view, run the following.

```sh
node tools/case-runner.mjs retry-once
node tools/case-runner.mjs retry-twice
node tools/case-runner.mjs retry-missing
node tools/case-runner.mjs retry-short
```

Expect `single_effect`, `duplicate_effect`, `history_absent` and `history_incomplete` respectively. This is detection only. Prevention requires the executing service’s durable, atomic idempotency. No supplied history establishes its own completeness.

The runner reports a sentence for each check. Exit 0 means the report was produced. Inspect the codes, including skipped checks. Use `--list` for case names or `--all` for a JSON array.

## Verify one synthetic refund

Run from the project root. Use the bundled trust snapshot only with these synthetic inputs.

```sh
v=test-vectors/ambit-receipt-v1
node cli.mjs verify "$v/fixed/valid-hybrid.json" \
  --trust "$v/fixed/trust.json" --evidence-map "$v/evidence-map.json" --require-hybrid
```

The expected output is `{"format":"ambit-receipt-v1","code":"ok"}` with exit 0. Replace the receipt filename with `changed-target.json` to see `invalid_signature` with exit 1. Omit the evidence map from the original command to see `missing_evidence` with exit 5.

For other inputs, select the issuer, key set, synthetic scope and path independently. Map each opaque evidence reference to a local filename relative to the map. The verifier checks the signed v1 payload, semantic fingerprint and digest of the supplied readback. The receiver still checks authorization, freshness, replay, the readback source and what the evidence shows.

| Exit | Code | Interpretation |
| ---: | --- | --- |
| 0 | `ok` | The selected format's checks passed. |
| 1 | `invalid_signature` | Signature structure, policy or verification failed. |
| 2 | `invalid_receipt`, `usage_error`, `io_error` | Inspect the JSON code for invalid data, arguments or a file read failure. |
| 3 | `digest_mismatch` | A fingerprint or artifact digest differs. |
| 4 | `untrusted_issuer` | No unique valid trust binding applies. |
| 5 | `missing_evidence` | Required evidence or a historical digest is absent. |
| 6 | `unknown_outcome` | The verified v1 payload explicitly records an unknown outcome. |
| 7 | `unsupported_algorithm` | The runtime lacks required algorithm support. |

Use `node cli.mjs --help` for syntax. The default format is `ambit-receipt-v1`. The optional `--require-hybrid` policy requires both signatures in profile order. The explicit historical modes `file-sha256` and `cava.receipt.v1` check digests only. Neither establishes issuer identity. Both fail under the hybrid requirement. There is no automatic fallback.

## Cite an r1 receipt

The [TRACE v0.2 and Capsule -07 examples](examples/citations/README.md)
cite the same USD 73.00 synthetic receipt. Each project's own verifier
checks the parent signature. The guide records the local commands, source
pins and results. These offline checks report pointer shape, full-envelope
digest agreement and child verification separately.

```sh
node tools/cite-check.mjs trace
node tools/cite-check.mjs capsule
node tools/cite-check.mjs capsule --no-declaration
```

Both controls return three `ok` fields. Withholding the Capsule type declaration
reports informational `reference_type_unresolved` and skips the child.
Compare `bare-refund`, `trace-refund` and `capsule-refund` with the case runner.
Each checks the same USD 73 child and receiver terms. The runner leaves parent authentication to the native tools. The [native mapping notes](profiles/receiver-cases.md#native-paths-and-reporting) cover the PIC bridge and Capsule cross-party evidence and settlement records.

## Cite a TRACE record or Capsule producer envelope

The [c2 adapter](IMPLEMENTING.md#citation-adapter-c2) uses the existing r1 observed evidence reference. The receiver supplies the exact child bytes and an optional detached native result. Run from the repository root.

```sh
v=test-vectors/citations-2
node tools/cite-check.mjs outward trace "$v/X-AT-ok.json" "$v/trust.json" examples/citations/trace-v0.2.json "$v/native/X-AT-ok.result.json"
node tools/case-runner.mjs X-AC-bad-child
node tools/case-runner.mjs X-AT-unbound
node tools/case-runner.mjs X-AT-missing
node tools/case-runner.mjs X-shared
```

The first command returns `ok / ok / child_verified` for pointer, digest and child. In `X-AC-bad-child`, r1 still returns `ok` and the bound native rejection gives `child_invalid`. A result for other bytes gives `child_result_unbound`. Omitting it gives `child_not_checked`. Ambit checks the binding. The receiver must authenticate the native report and decide whether its policy and time are acceptable.

## Check an expected call and approval

The optional [expectation profile](profiles/ambit-expectation-v1.md) and
[schema](profiles/ambit-expectation-v1.schema.json) use a separate synthetic
USD 25.00 case. Provide the envelope, receiver input, trust and readback in order.

```sh
e=test-vectors/ambit-expectation-v1
node tools/expect-check.mjs "$e/valid-hybrid.json" "$e/receiver.json" "$e/trust.json" "$e/refund-readback.json"
```

The receipt and expectation both return `ok`. The output explicitly reports
`readback_meaning: not_checked` because this receiver supplied no mapping.
Substitute `reuse.json`
to see r1 pass while the expected call differs. The [vectors](test-vectors/ambit-expectation-v1/cases.json)
also match the new call against the old approval and check an out-of-scope reviewer.

Supply the expected call and independently authenticated approval and delegation.
Success shows the receipt matches the expected call and the referenced approval
is bound and in scope. This profile checks no approval signature and establishes
no authenticity beyond the receiver's own authentication. It does not show that
money moved or execution was safe. Replay detection requires receiver state.
The optional seen-ID set is read only.

## Compare the readback and import a grant

```sh
node tools/case-runner.mjs unmapped-26
node tools/case-runner.mjs mapped-26
node tools/case-runner.mjs rar-control
node tools/case-runner.mjs rar-occurrence
```

Account 26 is expected and approved. The bound readback names account 25.
Adding the [mapping](test-vectors/receiver-2/account-26.json) changes the
readback finding from `not_checked` to `readback_mismatch`. The receipt
and authorization results remain `ok`.

The [RAR mapping](profiles/rar-refund-v1.json) uses a receiver-owned example
type with a synthetic grant. Supply the actual granted fields and verify
the authorization source independently. The same terms on a new occurrence
give `approval_not_bound` when the earlier approval is supplied.

```sh
e=test-vectors/ambit-expectation-v1
r=test-vectors/receiver-2
node tools/expect-check.mjs "$e/valid-hybrid.json" "$r/grant-receiver.json" "$e/trust.json" "$e/refund-readback.json" "$r/grant.json" --query "$r/query.json" --history "$r/one.json"
```

This control reports a mapped match and one posting in the view. Omitting
`--history` while retaining the query gives `history_absent` and exit 1.

## Check a grant, dispatch and sequence

Run the [r3 examples](test-vectors/receiver-3/README.md) independently. Each uses local synthetic evidence.

| Run from this directory | Receiver finding |
| --- | --- |
| `node tools/case-runner.mjs grant-second` | Two USD 30 actions on the same case total USD 60 against USD 50, giving `cumulative_over_grant`. |
| `node tools/case-runner.mjs status-middle` | A middle hop was revoked between approval and dispatch, giving `revoked_before_dispatch`. |
| `node tools/case-runner.mjs status-compromise` | The original `valid_at_dispatch` remains visible alongside a later `key_revoked_before_signing`. |
| `node tools/case-runner.mjs sequence-tail` | The receipt is in the witnessed range, but the presented list lacks the final position, giving `gap_detected`. |
| `node tools/case-runner.mjs trace-anchor-included` | The TRACE v0.2 citation is `included` under a pinned root. Membership alone leaves completeness open. |

Supply the grant window, event times, trust pins and ordered observations independently. Without full history the receiver cannot conclude `within_grant`. Without a checkpoint it cannot say that nothing is missing. The [receiver profile](profiles/receiver-3.md) specifies the supported CLL checkpoint and Capsule witness encoding.

## Reference and participation

- Read the [profile](profiles/ambit-receipt-v1.md), [JSON Schema](profiles/ambit-receipt-v1.schema.json), [refund template](profiles/synthetic-refund-v1.md) and [vector guide](test-vectors/ambit-receipt-v1/README.md).
- See [contributions](CONTRIBUTING.md), [governance](GOVERNANCE.md), [private reporting](SECURITY.md), [release procedure and naming](RELEASING.md) and [changes](CHANGELOG.md).
- New project material uses [Apache-2.0](LICENSE). Imported MIT portions retain the [original notices](NOTICE). [Provenance](PROVENANCE.md) identifies each file and its status.
