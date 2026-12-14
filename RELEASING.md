# Release procedure

This is a private, unreleased draft. [Conformance CI](.github/workflows/conformance.yml) runs tests. The manual
[release rehearsal](.github/workflows/release.yml) runs the tests, builds a
source tarball with npm pack and reruns the tests from the extracted package.
It records build metadata and hashes in provenance.json and SHA256SUMS. These
are local build records without a cryptographic attestation. A private repository
retains the rehearsal files for three days as a CI artifact. Otherwise the files
remain on the temporary runner. There is no publishing job.

## Name

The project label is the lowercase package name. To prepare a renamed copy, run `node tools/rename.mjs new-name` once from the draft root. It creates a new sibling folder, sets the package name and README heading, and leaves the original intact. The command name follows the package name. Run `node --run test` in the copy. Keep the clearance note until the owner confirms the name.

Profile identifiers, media types, fixture IDs, source paths and v1 filenames identify an existing format. Preserve them across project renames. Renaming signed fields or the media type requires a separately reviewed profile revision, regenerated inputs and compatibility tests.

## First release checklist

1. Confirm admission and transfer scope, cleared name, repository and package namespace, maintainers, specification editor, security contact, contribution terms and release authority. Resolve the rights to both historical fixtures and review all MIT notices. Keep the package private pending a separate distribution decision.
2. Select a semantic version for the verifier. Record it in package metadata and the changelog. Record the profile ID, schema digest, vector manifest digest, Node.js and OpenSSL versions, and any incompatible changes. Use a new version for corrections.
3. Have another reviewer run `node --run test` from a clean copy. Compare the selected results against the pinned baseline in [PROVENANCE.md](PROVENANCE.md). Record the CI run and the review decision. Check the source and vector bundles for unintended files, secrets and private keys.
4. Prepare a reviewed version tag of the form `vX.Y.Z`. Include the CLI, supporting modules, profile, schema, tests, generator, fixed vectors, expected results and documentation in the standalone source archive. Include LICENSE, NOTICE and PROVENANCE.md with each distribution. Preserve fixture bytes.
5. Compute SHA-256 for each final archive. Extract into an empty directory, check the hashes against the release record and repeat the documented offline tests. Record the tag, immutable revision, artifacts, checksums and release notes together. Only authorized custodians may publish after approval.

The runtime uses Node.js built-ins including OpenSSL-backed crypto. The workflow pins checkout and Node setup by revision. Review runtime and tooling licenses and bundled notices if distribution changes. No runtime or CI tool binaries are included here.
