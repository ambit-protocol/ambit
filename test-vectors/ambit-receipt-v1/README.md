# Receipt v1 test vectors

See [Implementing Receipt v1](../../IMPLEMENTING.md) for the r1 CLI contract and
[case hashes and exits](MANIFEST.json). To run another verifier from the project
root, use `node test-vectors/ambit-receipt-v1/check.mjs -- ./my-verifier`.

Run `node test-vectors/ambit-receipt-v1/check.mjs` from the project root. It checks the [SHA-256 list](SHA256SUMS) against all 41 files in `fixed/`, then compares stdout, stderr and process status with the [manifest](fixed/manifest.json) and [exit table](../../README.md#verify-one-synthetic-refund). A negative case passes when the CLI returns the specified failure.

The manifest contains 37 unique cases. Each has an ID, receipt file, format and expected code. The optional fields select local trust, an evidence map, a hybrid requirement or a reference SHA-256. Paths in the manifest are relative to its directory. Read evidence as raw bytes. The [example CLI map](evidence-map.json) instead resolves filenames from this guide's directory.

| Cases | Coverage |
| ---: | --- |
| 29 | V1 Ed25519, ML-DSA-65 and hybrid receipts, changes to action and approval fields, trust scope, signatures, canonical encoding, evidence and unknown outcomes. |
| 4 | Detached SHA-256 over the historical release bytes, including the final newline, with missing, modified and policy cases. |
| 4 | Historical CAVA embedded digest, changes, absence and rejection when presented as v1. |

The [release fixture](legacy/release-v1.4.0.json) has SHA-256 `d696e03dc6c639dd666284a091e417e6dd870b39c33a63dd3ab93ccfbfa636ea`. The [CAVA fixture](legacy/cava-receipt-v1.json) comes from the upstream synthetic set. These historical inputs exercise digest checks only.

## Generate a separate set

Use Node.js 24.22.0 and a new output directory. The [generator](generate.mjs) uses in-memory test keys and writes only public bindings, receipts, evidence and the manifest. Keep each set together. Different runs produce different keys and signatures. The manifest and the expected results stay the same.

```sh
v=test-vectors/ambit-receipt-v1
node "$v/generate.mjs" ./fresh-vectors
node "$v/check.mjs" ./fresh-vectors
```

For a temporary run with automatic cleanup, use `node --run test`. Never use synthetic keys as production trust anchors. See the [profile](../../profiles/ambit-receipt-v1.md) for error precedence and the [refund template](../../profiles/synthetic-refund-v1.md) for receiver checks.
