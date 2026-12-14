# Synthetic receiver cases · r2

Run each command from the repository root. These are original simulations of
reported problems, a proposal and a sample limitation. They make no finding
about deployments. Dates are issue opening dates.

| Public pattern and opening date | Run from the project root | Receiver finding | What remains open |
| --- | --- | --- | --- |
| [Agents SDK #5413](https://github.com/openai/openai-agents-python/issues/5413) · 2026-10-24 | `node tools/case-runner.mjs reused-call` | `approval_not_bound` because run B reuses run A’s local call ID. | The application must associate each approval with its original run. |
| [MCP #3394](https://github.com/modelcontextprotocol/modelcontextprotocol/issues/3394) · 2026-09-27 | `node tools/case-runner.mjs retry-twice` | `duplicate_effect` because a lost response and retry leave two distinct postings. | The receiver cannot prevent re-execution or see beyond the supplied history. |
| [Agentic Commerce Protocol #325](https://github.com/agentic-commerce-protocol/agentic-commerce-protocol/issues/325) · 2026-11-10 | `node tools/case-runner.mjs changed-checkout` | `expectation_mismatch` because the approved USD 25 order became USD 29. | The receiver cannot establish buyer intent or what the buyer saw. |
| [AP2 #327](https://github.com/google-agentic-commerce/AP2/issues/327) · 2026-08-10 | `node tools/case-runner.mjs no-rail` | `not_established` because the success claim has only an issuer-generated confirmation. | Neither settlement nor its failure follows from the receipt. |

## How to read the cases

- `unmapped-26` and `mapped-26` share the same e1 envelope, readback and
  hypothetical independently aligned receiver terms. The readback names
  account 25 and the expected target is account 26. Only the mapping changes.
- For `retry-once` and `retry-twice`, `try-1` commits `post-9` at
  1797242100. The response is lost. Twenty seconds later `try-2` returns
  either that same posting or a second one, `post-10`. In `retry-missing`
  the receiver has both attempt IDs and no resource view. In `retry-short`
  the ledger ends one second too early. All use the same approval snapshot.
- `rar-control` imports the granted terms. Compare `rar-account`,
  `rar-occurrence`, `rar-lower` and `rar-missing-approver`. Each keeps r1
  at `ok` while withholding an approval match.
- `bare-refund`, `trace-refund` and `capsule-refund` use one USD 73 child
  and receiver. Check each parent with its native tools independently.

[Case definitions](cases.json) and [runner contract](../../IMPLEMENTING.md#receiver-case-reports)
describe all 30 cases. Each case is a separate simulation. Never combine
their synthetic identifiers into a real approval or ledger history.
