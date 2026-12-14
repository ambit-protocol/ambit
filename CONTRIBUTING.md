# Contributing

For the local draft, keep proposed changes and evidence with the project team. After publication, open a project issue for discussion and link a focused pull request. Follow [SECURITY.md](SECURITY.md) for confidential reports.

## Propose a specification change

1. Identify the profile version, clause and affected inputs. Include a minimal synthetic example, observed result, expected code and exit status.
2. Explain the reason, compatibility impact, security considerations and migration path. Distinguish editorial changes from changes to acceptance, trust or result ordering.
3. For normative changes, update the profile, schema where applicable, verifier, generator, positive and negative cases, expected results and changelog together. Retain earlier versioned inputs. Propose a new profile identifier for incompatible wire changes.
4. Run `node --run test` with Node.js 24.22.0. Include the results, runtime versions and the reason for each changed fixture digest. A reviewer should reproduce the case and check the CLI output independently.

## Rights and review

Use synthetic data. Exclude live records, private keys and credentials. List each source revision, path, license, modification and relevant affiliation in the review. Update [PROVENANCE.md](PROVENANCE.md) and [NOTICE](NOTICE) when importing material.

Confirm your authority to submit new work under Apache-2.0. Preserve applicable third-party notices. Flag unclear rights or relevant patent concerns for review before inclusion. Follow any contribution and patent process adopted with the technical charter. An issue alone does not authorize a license change.

The maintainer records review, rationale and compatibility decisions under [GOVERNANCE.md](GOVERNANCE.md). Resolve objections or document deferral before merging.
