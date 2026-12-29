# File provenance

Local split prepared 2026-12-12. Each source key below resolves to one full repository revision. Paths are relative to that revision. Rows marked new describe original draft work under Apache-2.0. Their references give design context only. There is no local commit. Imported portions and derived test material retain the MIT notices in [NOTICE](NOTICE). Rights review remains open, including for the two historical fixtures.

## Source revisions

| Key | Repository | Commit |
| --- | --- | --- |
| S | [OndCo/Action-Effect-Spec](https://github.com/OndCo/Action-Effect-Spec/tree/e4e9ac289f7429499c846a2e51d0bc534e8abb2c) | `e4e9ac289f7429499c846a2e51d0bc534e8abb2c` |
| D | [OndCo/osuite-sdk](https://github.com/OndCo/osuite-sdk/tree/60331d63846d6cd2aa34e07fc391c74e26ef79b1) | `60331d63846d6cd2aa34e07fc391c74e26ef79b1` |
| B | [OndCo/Action-Effect-Bench](https://github.com/OndCo/Action-Effect-Bench/tree/2c5d94414738f42927892a03cbe5748608c713bb) | `2c5d94414738f42927892a03cbe5748608c713bb` |
| L | [spdx/license-list-data](https://github.com/spdx/license-list-data/tree/b8d6af45ad2fcfed61bb85a8ad068aa4a77eadf9) | `b8d6af45ad2fcfed61bb85a8ad068aa4a77eadf9` |
| P | [OndCo/Action-Effect-Spec](https://github.com/OndCo/Action-Effect-Spec/tree/e3402014e9f58077a63dfafd633d005926246799) | `e3402014e9f58077a63dfafd633d005926246799` |

S and D supply the receipt materials. B was reviewed for scope only at `docs/adoption/quickstart.md`, `.github/workflows/conformance.yml` and `runtime-pilot/`. Its effects comparison and live pilot are excluded. L supplies the license text. P is the comparison revision pinned by D in `.github/workflows/ci.yml`.

The local scope and governance inputs have no repository revision. Local references below identify the supplied planning files by filename and SHA-256.

| Key | Planning input | SHA-256 |
| --- | --- | --- |
| A1 | `asset-inventory-zh.md` | `41bd15cce8f3ec1b9663220821e537223205daf042d46dccd1b20de5477e5cf8` |
| A2 | `license-zh.md` | `a4740f0b964ab830d31fa65ab37abe9fa3a650af23f10ee5a38d431ac753b81b` |
| A3 | `proposal-issue-FILE-EN.md` | `b3dc47bd0f4d7ef227825212a92920b9b1bc0f899d297563d1ca2e6f5baa4ed0` |
| A4 | `readiness-gaps-zh.md` | `d890fe27d4afac11c66ef6f420bdd5dc1488718520b9d2207207ab8acde4cdd8` |

## Files

| Draft path | Source key and path | Origin and changes |
| --- | --- | --- |
| `LICENSE` | L `text/Apache-2.0.txt` | Unmodified Apache-2.0 text. |
| `NOTICE` | S `LICENSE`, D `LICENSE` and `sdk/LICENSE` | Both original MIT notices in full. D copies are identical. |
| `README.md` | A3, S `docs/aaif-sandbox-thesis.md`, D `sdk/receiptCli.mjs` | New overview, offline commands and exit table. |
| `CONTRIBUTING.md` | A2, A3, S `CONTRIBUTING.md` | New receipt change and rights review process. |
| `GOVERNANCE.md` | A3, A4, S `registry-and-governance.md` | New interim and conditional charter procedures. |
| `SECURITY.md` | A4, S `SECURITY.md`, D `SECURITY.md` and `sdk/receiptCli.mjs` | New private routing and local file guidance. |
| `RELEASING.md` | A1, A2, A3, A4 | New release checklist and rename procedure. |
| `CHANGELOG.md` | A1, S `test-vectors/ambit-receipt-v1/generate.mjs`, P `test-vectors/ambit-receipt-v1/generate.mjs` | New unreleased change summary. |
| `PROVENANCE.md` | A1–A4, S, D, B, L, P as listed here | New inventory and comparison record. |
| `package.json` | A1, A2, A4, D `sdk/package.json` | New private placeholder, scripts and built-in-only runtime. |
| `tools/rename.mjs` | Local naming requirement | New private draft copy utility. No upstream file. |
| `.github/workflows/conformance.yml` | S `.github/workflows/consumers.yml` | MIT workflow adapted to one offline test job. Action pins retained. |
| `.github/workflows/codeql.yml` | Local workflow | Static analysis for JavaScript and TypeScript. Uses the checkout revision from the conformance workflow. |
| `.github/dependabot.yml` | Local configuration | Groups monthly workflow action updates into one pull request. |
| `cli.mjs` | D `sdk/receiptCli.mjs`, `sdk/cli.js` (dispatch reference) | MIT verification branch with standalone entry point. No emission or product mode. |
| `src/verify.mjs` | D `sdk/ambit-receipt.mjs` | MIT subset. Strict parsing, trust, signatures, evidence and historical digest logic. Removed issuance. |
| `src/protocol.mjs` | D `sdk/runtime/protocol.mjs` | MIT subset. Object checks, canonical JSON and SHA-256 only. |
| `src/dsse.mjs` | D `sdk/governed-tools/dsse.mjs` | MIT subset. Exact fields and pre-authentication encoding only. |
| `src/receipt-crypto.mjs` | D `sdk/receipt-crypto.mjs` | MIT subset. Algorithm parameters, runtime support, Base64, key import and verification only. |
| `test/verify.test.mjs` | D `sdk/test/ambit-receipt.test.mjs`, `sdk/test/ambit-conformance.test.mjs` | MIT verification tests adapted to fixed inputs. Added limits, schema identifiers, map and fresh-key tests. |
| `profiles/ambit-receipt-v1.md` | S `profiles/ambit-receipt-v1.md` | MIT. Updated introduction and naming. Removed product cross-link. |
| `profiles/ambit-receipt-v1.schema.json` | S `profiles/ambit-receipt-v1.schema.json` | MIT. Neutral display title only. All constraints unchanged. |
| `profiles/synthetic-refund-v1.md` | S `profiles/synthetic-refund-v1.md` | MIT. Updated link text and local verification instructions. |
| `test-vectors/ambit-receipt-v1/synthetic-refund.json` | S `test-vectors/ambit-receipt-v1/synthetic-refund.json` | MIT. Byte-for-byte fixture. |
| `test-vectors/ambit-receipt-v1/refund-readback.json` | S `test-vectors/ambit-receipt-v1/refund-readback.json` | MIT. Byte-for-byte fixture. |
| `test-vectors/ambit-receipt-v1/legacy/cava-receipt-v1.json` | S `test-vectors/ambit-receipt-v1/legacy/cava-receipt-v1.json` | MIT. Byte-for-byte fixture. |
| `test-vectors/ambit-receipt-v1/legacy/release-v1.4.0.json` | S `test-vectors/ambit-receipt-v1/legacy/release-v1.4.0.json` | MIT. Byte-for-byte fixture. |
| `test-vectors/ambit-receipt-v1/README.md` | S `test-vectors/ambit-receipt-v1/README.md` | Adapted MIT guide for the local snapshot, examples and checker. |
| `test-vectors/ambit-receipt-v1/generate.mjs` | S `test-vectors/ambit-receipt-v1/generate.mjs` | MIT. Changed canonicalizer import and console label. |
| `test-vectors/ambit-receipt-v1/check.mjs` | S `test-vectors/ambit-receipt-v1/check.mjs` | MIT. Standalone CLI, fixed hashes, exact stdout and stderr, manifest and count checks. |
| `test-vectors/ambit-receipt-v1/canonical.mjs` | S `implementations/javascript/strict-json.mjs` | MIT. Only canonical byte encoding and its prerequisites. |
| `test-vectors/ambit-receipt-v1/evidence-map.json` | S `test-vectors/ambit-receipt-v1/generate.mjs`, D `sdk/receiptCli.mjs` | New local map from the valid hybrid case. |
| `test-vectors/ambit-receipt-v1/SHA256SUMS` | S `test-vectors/ambit-receipt-v1/generate.mjs` outputs listed below | New SHA-256 list over all 41 fixed files in filename order. |

## Fixed synthetic snapshot

One local run of the unmodified S generator produced the following files using Node.js 24.22.0 and OpenSSL 3.5.8. The generator uses S `implementations/javascript/strict-json.mjs` and the four byte-for-byte fixtures above. The generated test material is tracked with its MIT source. These are locally generated bytes, distinct from any previously distributed archive. No private keys are included.

[SHA256SUMS](test-vectors/ambit-receipt-v1/SHA256SUMS) pins each file. The [manifest](test-vectors/ambit-receipt-v1/fixed/manifest.json) pins expected results and input selection. Its SHA-256 is `b53c7a1156b3baef73fefdc37491c404a12cd83dd81a1777f15b0a35e321f770`. Exit codes follow D `sdk/receiptCli.mjs`.

| Draft path | Generator | Role or expected result |
| --- | --- | --- |
| `test-vectors/ambit-receipt-v1/fixed/manifest.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | Case definitions and expected codes. |
| `test-vectors/ambit-receipt-v1/fixed/trust.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | Test public keys and bindings. |
| `test-vectors/ambit-receipt-v1/fixed/refund-readback.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | Exact S readback bytes. |
| `test-vectors/ambit-receipt-v1/fixed/wrong-readback.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | Readback with an extra newline. |
| `test-vectors/ambit-receipt-v1/fixed/valid-ed25519.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `ok`, exit 0 |
| `test-vectors/ambit-receipt-v1/fixed/valid-ml-dsa-65.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `ok`, exit 0 |
| `test-vectors/ambit-receipt-v1/fixed/valid-hybrid.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `ok`, exit 0 |
| `test-vectors/ambit-receipt-v1/fixed/changed-target.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_signature`, exit 1 |
| `test-vectors/ambit-receipt-v1/fixed/changed-amount.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_signature`, exit 1 |
| `test-vectors/ambit-receipt-v1/fixed/changed-action-id.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_signature`, exit 1 |
| `test-vectors/ambit-receipt-v1/fixed/changed-decision.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_signature`, exit 1 |
| `test-vectors/ambit-receipt-v1/fixed/changed-approval-status.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_signature`, exit 1 |
| `test-vectors/ambit-receipt-v1/fixed/changed-tool-path.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_signature`, exit 1 |
| `test-vectors/ambit-receipt-v1/fixed/changed-approver.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_signature`, exit 1 |
| `test-vectors/ambit-receipt-v1/fixed/semantic-digest-mismatch.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `digest_mismatch`, exit 3 |
| `test-vectors/ambit-receipt-v1/fixed/evidence-digest-mismatch.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `digest_mismatch`, exit 3 |
| `test-vectors/ambit-receipt-v1/fixed/missing-evidence.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `missing_evidence`, exit 5 |
| `test-vectors/ambit-receipt-v1/fixed/unknown-outcome.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `unknown_outcome`, exit 6 |
| `test-vectors/ambit-receipt-v1/fixed/missing-outcome.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_receipt`, exit 2 |
| `test-vectors/ambit-receipt-v1/fixed/missing-trust.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `untrusted_issuer`, exit 4 |
| `test-vectors/ambit-receipt-v1/fixed/untrusted-issuer.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `untrusted_issuer`, exit 4 |
| `test-vectors/ambit-receipt-v1/fixed/untrusted-tool-path.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `untrusted_issuer`, exit 4 |
| `test-vectors/ambit-receipt-v1/fixed/untrusted-synthetic-scope.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `untrusted_issuer`, exit 4 |
| `test-vectors/ambit-receipt-v1/fixed/untrusted-mixed-pair.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `untrusted_issuer`, exit 4 |
| `test-vectors/ambit-receipt-v1/fixed/invalid-signature-ed25519.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_signature`, exit 1 |
| `test-vectors/ambit-receipt-v1/fixed/invalid-signature-ml-dsa-65.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_signature`, exit 1 |
| `test-vectors/ambit-receipt-v1/fixed/missing-hybrid-signature.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_signature`, exit 1 |
| `test-vectors/ambit-receipt-v1/fixed/extra-signature.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_signature`, exit 1 |
| `test-vectors/ambit-receipt-v1/fixed/duplicate-signature.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_signature`, exit 1 |
| `test-vectors/ambit-receipt-v1/fixed/reordered-signatures.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_signature`, exit 1 |
| `test-vectors/ambit-receipt-v1/fixed/hybrid-required.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_signature`, exit 1 |
| `test-vectors/ambit-receipt-v1/fixed/noncanonical-payload.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_receipt`, exit 2 |
| `test-vectors/ambit-receipt-v1/fixed/duplicate-envelope-member.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_receipt`, exit 2 |
| `test-vectors/ambit-receipt-v1/fixed/legacy-file.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `ok`, exit 0 |
| `test-vectors/ambit-receipt-v1/fixed/legacy-file-digest-mismatch.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `digest_mismatch`, exit 3 |
| `test-vectors/ambit-receipt-v1/fixed/legacy-file-missing-digest.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `missing_evidence`, exit 5 |
| `test-vectors/ambit-receipt-v1/fixed/legacy-file-hybrid-required.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_signature`, exit 1 |
| `test-vectors/ambit-receipt-v1/fixed/legacy-cava.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `ok`, exit 0 |
| `test-vectors/ambit-receipt-v1/fixed/legacy-cava-changed-target.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `digest_mismatch`, exit 3 |
| `test-vectors/ambit-receipt-v1/fixed/legacy-cava-missing-hash.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `missing_evidence`, exit 5 |
| `test-vectors/ambit-receipt-v1/fixed/legacy-cava-as-ambit.json` | S `test-vectors/ambit-receipt-v1/generate.mjs` | `invalid_receipt`, exit 2 |

## SDK comparison

D `sdk/cli.js` (version 2.23.0) and the standalone CLI both matched all 37 cases under the unmodified S checker. The 36 cases generated at P also matched both CLIs. S adds `changed-approval-status` with expected `invalid_signature`, exit 1. The comparison covers result format, code and exit status. It excludes issuance and external implementation tests.

With separate, read-only source checkouts at the listed revisions, run from the draft root. The following checks are optional. The normal test suite needs no checkouts.

```sh
v=test-vectors/ambit-receipt-v1
node "../sources/Action-Effect-Spec/$v/check.mjs" ../sources/osuite-sdk/sdk/cli.js "$v/fixed"
node "../sources/Action-Effect-Spec/$v/check.mjs" cli.mjs "$v/fixed"
```

## Receiver additions, 2026-12-14

The root [manifest](MANIFEST.json) lists input hashes. The expectation profile,
schema, receiver input, case definitions, `src/expectation.mjs`, the two
`tools/*-check.mjs` adapters, `test/receiver.test.mjs` and accompanying
documentation are new draft work. The package test command and draft copy
tool now include both suites.

The e1 envelopes, trust snapshot and readback are synthetic artifacts from
a local four-format comparison run on 2026-12-14, generated with the
receipt fixture generator adapted for USD 25.00, including B10 and B11.
The original MIT notices apply to derived test material. The c1 parents
and public test keys are newly generated synthetic data using the
[listed tools and source revisions](examples/citations/README.md).
No parent verifier or private key is included. The optional internal Python
cross-check adapts the local portability exercise and is excluded from the
package.

## Receiver cases r2, 2026-12-14

The additional receiver modules, grant mapping, runner, reason text, tests
and documentation are local draft work. The [r2 data](test-vectors/receiver-2/)
uses synthetic terms and separate simulations, including locally generated
Ed25519 receipts with a public test pin. No private key is included. The
USD 25 and USD 73 controls reuse existing synthetic inputs and notices.
The linked issue reports informed the failure patterns. No issue text,
implementation or transaction data was imported. The root manifest records
the source revisions for the native mapping notes and the wording guide.

## Receiver cases r3, 2026-12-14

The [receiver modules and rules](profiles/receiver-3.md), tests and
[case data](test-vectors/receiver-3/) are local draft work. Two new USD 30
receipts use synthetic Ed25519 keys and e1-style refund terms. Public pins
from e1 and r1 model retained and replacement keys. The sequence example
uses the local Capsule strict-vector helpers and CLL checkpoint encoder
on three full-envelope digests, with a separate test key for the scitt-cose
witness receipt. The TRACE example uses the existing c1 parent and an
offline two-leaf anchor. See the [source pins](profiles/receiver-3.md#source-pins).
The external implementations were used locally for fixture preparation and
cross-checks. No external implementation or private key is bundled.

## Citation adapter c2, 2026-12-14

The [c2 cases](test-vectors/citations-2/cases.json) reuse synthetic composition
inputs from the local AAIF-10 run against the Ambit export at `2e759f1`.
The retry parent changes the execution reference and was issued again with
the synthetic Ed25519 key. The receiver view adapts the r2 and r3 histories.
The [capture helper](test-vectors/citations-2/capture.py) calls external
implementations at the [pinned revisions](MANIFEST.json) for fixture preparation.
The [native outputs](test-vectors/citations-2/native/) retain their diagnostics.
The receiver, tests and new documentation are local draft work. Neither the
native implementations nor private keys are included.

## OpenID AIIM agentic commerce, 2026-12-18

The [interop folder](interop/oidf-aiim-agentic-commerce/) contains original
Apache-2.0 work based on the acceptance cases and outcome terms in
[revision 3 of the use case](https://github.com/frostyhand/cg-ai-identity-management/blob/7955776cc26938e7122d931f49cfc597ca378b97/deliverable/use-cases/agentic-commerce.md).
The expected verdicts precede the run. The generator produced synthetic
purchase inputs with an ephemeral Ed25519 key. Only the public key is included.
The replay script, README and results table document the receiver checks.
The reports and replay results come from [Ambit at `8a67a26`](https://github.com/ambit-protocol/ambit/tree/8a67a26ed794c7d8ad410bf0e5a76a19969a7298),
including the existing `no-rail` refund control.
