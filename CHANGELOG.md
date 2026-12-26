# Changelog

## Unreleased

- The CLI names the declared format on stderr when it is given a file in another evidence format. The JSON result on stdout and the exit codes are unchanged.
- Added `test-vectors/reply-loss-1`: 11 synthetic, illustrative scenarios for retries after a lost reply (hold while unresolved, refuse after a confirmed posting, release once after definitive closure, accept a separately approved second order), plus 11 existing controls. They are worked examples for discussion, not a conformance suite; the r1 profile, verifier, vectors and CLI exit codes are unchanged.
- Added citation adapter c2 with 17 cases, bringing the local total to 165. The 148 earlier cases retain their expected results. The r1 profile, verifier, vectors and CLI exit codes are unchanged.
- Added separate outward pointer, digest and child findings for TRACE records and Capsule producer envelopes. The receiver supplies detached native results. The fixtures retain native signature failures and matching positive controls.
- Preserved both citations of a shared child while computing one receiver view per action. Added controls for two distinct postings. Documented the receiver decisions, native checks and TRACE hosting option.

- Added receiver revision r3 with 30 cases, bringing the offline suite to 148. The original 118 cases and the r1 claim remain unchanged.
- Added case totals under a grant, dispatch and signing status with separate later findings, and a witnessed sequence check with a separate TRACE inclusion report.
- Extended the direct receiver CLI and case runner with optional local inputs, evidence hashes and per-check reasons. Documented the profile boundaries and conformance surface.

- Added 30 receiver cases in revision r2, including four public problem patterns and the same receiver check across bare, TRACE and Capsule inputs.
- Added optional readback pointers and an explicit unchecked reason to the expectation output. Existing e1 verdict pairs and c1 output are unchanged.
- Added a receiver-owned RFC 9396 example mapping and detection of distinct resource postings over a declared window.
- Added an offline case runner with input hashes and bounded findings for all 118 cases. Native parent authentication stays separate.

- Added two offline citations of one r1 envelope, pinned the Capsule type declaration and recorded local parent checks. Suite c1 covers 15 cases.
- Added the optional expectation v1 schema, receiver verifier and 36 e1 cases covering expected calls, approval binding, delegation scope and replay. The 37-case r1 suite, verifier and claim remain unchanged.
- Indexed all three suites in the root manifest and included the new examples in draft copies.

- Collected the v1 receipt profile, schema, synthetic refund template and verification examples.
- Extracted the offline verification CLI with explicit digest-only historical modes.
- Fixed 37 test cases and their expected outcomes, including a changed approval status in addition to the 36 cases exercised by the SDK's pinned revision.
- Added fresh-key generation, input and CLI regression tests, a local CI command and draft governance and release procedures.
