# Security

## Private reporting

Email [ambit@ond.cc](mailto:ambit@ond.cc) to report security issues in this repository's profiles, verifier, CLI or test vectors. Do not open a public issue.

Include the affected commit, profile ID and relevant file paths. Give the Node.js and OpenSSL versions, steps to reproduce with minimal synthetic inputs, expected and actual results, and impact. Omit credentials, private keys and personal data.

If the issue also affects the upstream [profile](https://github.com/OndCo/Action-Effect-Spec/blob/e4e9ac289f7429499c846a2e51d0bc534e8abb2c/SECURITY.md) or [verifier](https://github.com/OndCo/osuite-sdk/blob/60331d63846d6cd2aa34e07fc391c74e26ef79b1/SECURITY.md), follow that project's private reporting instructions as well.

Maintainers should reproduce privately, identify affected versions, coordinate remediation and publish a sanitized advisory with corrected versions and checksums.

## Verification boundary

- Choose trust snapshots independently. Scope the issuer, tool path, synthetic flag and complete key set. Apply your own rotation, revocation, replay and freshness policy.
- Supply a receiver-controlled map of opaque references to local files. Relative paths can include parent directories and follow symbolic links. Review the resolved paths and file sizes before running. Do not use an untrusted map or arbitrary device files.
- The v1 envelope and decoded payload each have a 1 MiB and 64-level limit. The CLI reads local files into memory before validation. Bound local input sizes separately.
- Check the underlying authorization and readback records. Treat unknown results and missing evidence as unresolved. Historical digest matches only concern the bytes or fields covered.
- Compare release hashes with a separately trusted record. Keep the synthetic trust snapshot separate from real trust inputs.
