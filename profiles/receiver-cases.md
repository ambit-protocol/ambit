# Receiver checks for one action · revision r2

Run [the cases](../test-vectors/receiver-2/cases.json) from the repository root.
The [expectation profile](ambit-expectation-v1.md) owns the expected call,
approval, prior-use check and readback comparison. These adapters leave r1 intact.
Use the same strict UTF-8 parser and r1 limits for the grant, query and history.
Each is a closed JSON object. Times are nonnegative safe integer Unix seconds.

## Granted terms

Use the resource server’s authenticated projection of **granted**
[OAuth authorization details](https://www.rfc-editor.org/rfc/rfc9396.html#section-9).
Requested terms can differ from the grant. Check issuer, audience, token validity,
revocation and authorization source outside this adapter. Pass no bearer token.

The [mapping file](rar-refund-v1.json) pins the source and version. Its
`https://receiver.example/authorization-details/synthetic-refund/v1` is a
receiver-owned example. RFC 9396 defines no refund type here. Require exactly one
entry in the [projection](../test-vectors/receiver-2/grant.json). Reject multiple
entries with `ambiguous_grant` and an unsupported type with `unsupported_grant`.
Other invalid input gives `invalid_grant`, including zero entries, unknown
fields, duplicate names and lossy numbers.

| Granted field | Receiver interpretation |
| --- | --- |
| `operation` | Require `refund` and map to `payments.refund`. |
| `account` | Use the exact nonempty string as target. |
| `currency` | Accept USD or CAD at scale 2 in this example. |
| `amount_minor` | Require a nonnegative safe JSON integer in minimal decimal form and convert exactly to the amount value string. |
| `valid_from` and `expires_at` | Require a nonempty interval and `valid_from ≤ evaluated_at < expires_at`, else reject an out-of-window evaluation with `grant_out_of_time`. |

Supply a separate [receiver input](../test-vectors/receiver-2/grant-receiver.json)
with just `id` in `action` before expansion. Keep the approval, its approver and
the delegation independent. The mapper never derives them from the grant or
receipt. Missing reviewer identity gives `missing_approver`. Apply the ordinary
expectation rules to the expanded document, including the separate delegation
expiry. The receiver must assign a distinct occurrence across runs even if a
tool reuses its local call ID.

## Count postings for one operation

The [query](../test-vectors/receiver-2/query.json) comes from the receiver’s
operation log. The [view](../test-vectors/receiver-2/one.json) comes from the
resource. Authenticate each source and the join independently before relying
on the result. IDs are nonempty exact strings within their respective domains.

| Identifier | Meaning |
| --- | --- |
| `action_id` | The approved occurrence, matched against the verified receipt. |
| `approval_id` | The approval record referenced by the receipt, checked separately for prior use. |
| `operation_id` | The receiver’s stable resource operation across deliveries, shared by query and view. |
| `attempt_ids` | A nonempty list of distinct deliveries for that operation. |
| `posting_id` | A resource commitment that may appear in several responses. |

Both inputs require inclusive `from` and `through` with `from ≤ through`.
The view declares `complete` as a boolean and lists observations of committed
postings in `postings`. Each row contains `attempt_id`, `posting_id` and
observation time `at` inside the view. Pending requests and issuer confirmation
numbers cannot supply posting IDs. A cached response may identify an earlier
posting. Count all distinct postings in the requested interval for that operation,
including extra attempts. Ignore rows outside the requested interval.

1. No view gives `history_absent`. A malformed view or query, missing window,
   unmatched operation, action or approval gives `history_incomplete`.
2. At least two distinct observed posting IDs give `duplicate_effect` even if
   coverage is partial.
3. One posting gives `single_effect` only when the view declares completeness,
   spans the query and accounts for every requested attempt.
4. Otherwise return `history_incomplete`, including zero observations.

These findings concern the supplied records and window. A receiver cannot
establish the truth of a completeness flag from this file. A replayed approval
may coexist with one posting. An empty approval snapshot may coexist with two.
This is detection only. Prevention requires durable, atomic idempotency at the
executing service.

## Native paths and reporting

The runner reports pointer structure and resolution separately from native
parent authentication. Follow the [pinned parent procedure](../examples/citations/README.md#local-parent-verification)
and retain its results separately. A malformed pointer skips resolution.
An unresolved reference or digest failure skips the child. A parent's result
never changes because of a child result.

- With [TRACE's PIC bridge](https://github.com/agentrust-io/trace-spec/blob/9cf7c2e1463f7f436a975684bcb81691544078f2/docs/integration/pic-trace-bridge-v1.md#successor-observation-binding),
  keep native authorization and call binding, observer proof, independence and
  freshness checks. The four-field comparison can inform an application
  predicate after native verification. Preserve the native verdict and digest rules.
- With [Capsule cross-party evidence](https://github.com/action-state-group/agent-action-capsule/blob/c642cae462fbb57a75029739f9e6f7fa56539d58/spec/draft-mih-scitt-agent-action-capsule-07.md#L721-L799)
  and [settlement records](https://github.com/action-state-group/agent-action-capsule/blob/c642cae462fbb57a75029739f9e6f7fa56539d58/spec/draft-mih-agent-settlement-records-01.md#L481-L490),
  retain native evidence levels, linkage, proof checks and later reversals.
  A consumer can compare the payment reference and refund terms against its
  own records before counting postings.

The examples resolve cited r1 bytes. They do not implement either native proof
system or authenticate a settlement. No case provides independently authenticated
rail evidence. A verified receipt therefore leaves `outcome` at `not_established`.
Missing evidence does not establish failure. A mismatched readback contradicts
the expected fields without establishing actual resource state.

Sentences follow the [TRACE wording guide](https://github.com/agentrust-io/trace-spec/blob/9cf7c2e1463f7f436a975684bcb81691544078f2/docs/verification-outcome-statements.md)
at `9cf7c2e1463f7f436a975684bcb81691544078f2`. Retain inputs, trust settings,
evaluation time, coverage, case report and native findings together. Keep
secrets out of shared reports.

## Additional receiver inputs

[Revision r3](receiver-3.md) adds three independent checks. A retry view
for one operation cannot represent grant-wide history. A prior-use set
cannot represent revocation status. An individual envelope digest cannot
represent a checkpointed interval. Supply each requested input separately
and keep the r2 findings with the new results.
