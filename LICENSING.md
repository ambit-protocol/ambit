# Ambit licensing proposal for Linux Foundation review

This draft maps all 208 tracked files at [8a67a26](https://github.com/ambit-protocol/ambit/tree/8a67a26ed794c7d8ad410bf0e5a76a19969a7298). It leaves the existing licenses, notices, headers and package metadata unchanged. The proposed split is [Community Specification License 1.0](01-community-specification-license-v1.md) (CSL 1.0) for specification material and [Apache-2.0](LICENSE) for software. Retain the [MIT notices](NOTICE) for imported portions and derived fixtures identified in [PROVENANCE.md](PROVENANCE.md). Review those sources before adopting the split.

Proposed Ambit notice holder — [COPYRIGHT HOLDER — to be confirmed; proposed: Omnind US Inc.]

## Path map

Normative material states what a verifier must do for the particular profile or claim it implements. Informative material illustrates or explains it. A directory entry covers its descendants, subject to the more specific entries below.

| Path at 8a67a26 | Proposed treatment | Role |
| --- | --- | --- |
| `profiles/ambit-receipt-v1.md` | CSL 1.0 | Normative receipt format, verification order and results. |
| `profiles/ambit-receipt-v1.schema.json` | CSL 1.0 | Normative constraints on the envelope, decoded payload and trust input. |
| `profiles/ambit-expectation-v1.md` | CSL 1.0 | Normative for the optional expectation profile. |
| `profiles/ambit-expectation-v1.schema.json` | CSL 1.0 | Normative receiver input constraints for that profile. |
| `profiles/receiver-cases.md`, `profiles/receiver-3.md` | CSL 1.0 | Normative for the corresponding r2 and r3 checks. |
| `profiles/rar-refund-v1.json` | CSL 1.0 | Mapping specific to the r2 synthetic grant checks. |
| `profiles/synthetic-refund-v1.md` | CSL 1.0 | Acceptance rules for that template only. The simulated transaction is illustrative. |
| `IMPLEMENTING.md` | CSL 1.0 | Suite claims, runner contract, verification rules and citation adapter requirements. Example invocations are informative. |
| `MANIFEST.json` | CSL 1.0 | Suite index and input pins. A hash entry does not change a file’s license or role. |
| `test-vectors/ambit-receipt-v1/` | CSL 1.0 | r1 fixed inputs, expected results, manifests and checksums. Legacy and generation inputs, sample map and guide support replay. See code exceptions below. |
| `test-vectors/ambit-expectation-v1/` | CSL 1.0 | e1 inputs and result pairs. |
| `test-vectors/receiver-2/`, `test-vectors/receiver-3/` | CSL 1.0 | Receiver inputs and expected results. README guides are informative. |
| `test-vectors/citations-2/` | CSL 1.0 | c2 cases, JSON and COSE inputs and detached results. Raw diagnostics are supporting records. See code exception below. |
| `examples/` (including `examples/citations/`) | CSL 1.0, informative | c1 examples and data. The Capsule example selects a specific artifact declaration. Preserve pinned bytes where other suites reuse them. |
| `test-vectors/ambit-receipt-v1/canonical.mjs`, `test-vectors/ambit-receipt-v1/check.mjs`, `test-vectors/ambit-receipt-v1/generate.mjs` | Apache-2.0 | Canonicalizer, checker and generator. |
| `test-vectors/citations-2/capture.py` | Apache-2.0 | Fixture capture script. |
| `cli.mjs`, `src/` | Apache-2.0 | Offline reference verifier and command-line interface. |
| `test/`, `tools/`, `internal/` | Apache-2.0 | Executable tests, adapters, utilities and internal Python cross-check with its guide. |
| `.github/`, `.gitignore`, `.npmignore`, `package.json` | Apache-2.0 | CI, release tooling, exclusions and package configuration. Review the packaged contents separately. |
| `README.md`, `CHANGELOG.md` | Apache-2.0, informative | Project overview, command examples and change history. |
| `CONTRIBUTING.md`, `GOVERNANCE.md` | Apache-2.0, project administration | Existing interim procedures. Reconcile with the proposed numbered policies before adoption. |
| `RELEASING.md`, `SECURITY.md`, `PROVENANCE.md` | Apache-2.0, project documentation | Release, reporting and origin records. Preserve third-party credits. |
| `LICENSE` | Preserve verbatim | Apache-2.0 text for software. |
| `NOTICE` | Preserve verbatim | Two MIT notices from the source projects. |

## What counts toward a claim

Both schemas define required fields. The proposal treats their constraints as normative alongside the profile text. The text also sets checks beyond JSON validation, including signature verification and result ordering.

Keep vector data with the specification because independent implementations need the same inputs and expected outcomes. For example, [the r1 claim](IMPLEMENTING.md#exact-claim-for-revision-r1) requires all 37 fixed cases. The supplied runner is optional. The other suites have separate scopes. For LF review, should required inputs, pins and expected results be normative only for their named claims, or also for profile conformance? This includes the [artifact declaration](examples/citations/ambit-receipt-v1.md) when selected by a particular case. The example itself makes no general conformance claim.

## Draft files and source

Files `00` through `06` come from [CommunitySpecification/Community_Specification at 8a05e46d768ac0525af882b619c42f3380a9e869](https://github.com/CommunitySpecification/Community_Specification/tree/8a05e46d768ac0525af882b619c42f3380a9e869). The [contributor agreement](00-contributor-license-agreement.md), [license text](01-community-specification-license-v1.md) and [contribution policy](06-contributing.md) are unchanged, including the Joint Development Foundation attribution and CC-BY-4.0 notice on the license text. The [scope](02-scope.md), [notices](03-notices.md), [license designation](04-license.md) and [governance](05-governance.md) contain the Ambit draft entries. These documents and this review map are separate from the technical conformance requirements.
