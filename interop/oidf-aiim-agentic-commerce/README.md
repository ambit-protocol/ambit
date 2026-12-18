# OpenID AIIM agentic commerce

[Use case, revision 3 at `7955776`](https://github.com/frostyhand/cg-ai-identity-management/blob/7955776cc26938e7122d931f49cfc597ca378b97/deliverable/use-cases/agentic-commerce.md) · [PR #27](https://github.com/openid/cg-ai-identity-management/pull/27) · [Ambit at `8a67a26`](https://github.com/ambit-protocol/ambit/tree/8a67a26ed794c7d8ad410bf0e5a76a19969a7298)

We ran Ambit’s offline receipt and receiver checks against the [seven acceptance cases](table.md) using synthetic data only. Six cases allowed a full or partial comparison. All six matched the [expected verdicts](expected-verdicts.json).

**Case 6** asks for separate outcomes for two attempts. A’s response was lost, so its outcome stayed unknown. A denial for B alone cannot establish that B was refused before dispatch. Verifying that refusal is outside Ambit’s scope.

We committed the expected verdicts before any run. The first commit in this folder preserves the file and author time from our working record (2026-12-17 10:45 ET).

## Rerun offline

Node 24 or later; byte-identical reports on 24.22.0. Run from the repository root.

```sh
sh interop/oidf-aiim-agentic-commerce/rerun.sh
git diff --exit-code HEAD -- interop/oidf-aiim-agentic-commerce/runs/
```

The [script](rerun.sh) verifies the [input hashes](inputs/sha256.json), runs all seven cases and checks the receiver codes against the [expected verdicts](expected-verdicts.json). On 24.22.0 it rewrites all 25 [reports](runs/). On other versions it rewrites 24 and compares the new [refund control](runs/no-rail.json) with the committed copy, ignoring only the `node` value. It leaves that file unchanged and fails on any other difference.

The [generator](generate.mjs) used a fresh Ed25519 test key. Replay uses the [saved inputs](inputs/) and public key.

This folder is licensed under Apache-2.0.
