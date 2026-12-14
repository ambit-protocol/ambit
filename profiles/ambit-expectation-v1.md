# Ambit expectation v1

This optional receiver profile applies to one approved monetary action with
an observed outcome. It consumes an unmodified [r1 receipt](ambit-receipt-v1.md).
It adds no fields to the receipt and changes no r1 result.

## Receiver inputs

Supply independent r1 trust and readback bytes, plus one [receiver
document](../test-vectors/ambit-expectation-v1/receiver.json) conforming to
the [schema](ambit-expectation-v1.schema.json). Obtain the expected call
from the receiver's own request. Resolve the approval and delegation through
a trusted source, authenticate both records and check any signatures before
constructing the document. Use unique, immutable IDs in the same trust domain
as the receipt. Never fill missing expectations from the presented payload.
An opaque approval digest alone cannot supply the approver or scope. This
version takes the resolved approval record.

Use r1 payload JSON limits, Unicode, integer and canonicalization rules.
The receiver document itself may be pretty-printed. Compare strings exactly.
Objects are closed except for `action.semantics`. All its fields participate,
including any additional application fields. In this profile `target` is the
account identifier. `amount` and `limit` each have an uppercase three-letter
currency `unit`, decimal `scale` (0–99) and nonnegative integer `value` (up
to 38 digits). Both numbers are minimal decimal strings. For example, USD
with scale `"2"` and value `"2500"` represents USD 25.00. Do no conversion
or rounding. Times are nonnegative safe integer Unix seconds. Supply the
receiver's evaluation time explicitly.

## Ordered checks

Keep the original r1 code in `receipt`. Report `readback_meaning` and
`readback_reason` separately, including when skipped. The first applicable
failure below determines `expectation`. The [optional grant adapter](receiver-cases.md)
runs after r1 and before checking the expanded receiver document.

1. Verify r1 on the same envelope bytes, including trust and readback.
   For any r1 result other than `ok`, return `not_checked`.
2. Reject invalid JSON or r1 input limits with `invalid_expectation`. For
   an object with an absent or null approval or delegation return
   `missing_approval` or `missing_delegation`, in that order. Other schema
   errors give `invalid_expectation`.
3. Require `decision` equal to `allow`. Match the expected occurrence ID,
   path and entire canonical semantics. Recompute the lowercase SHA-256
   of canonical `{"semantics":…,"tool_path":…}` from the expectation and
   compare with `action.semantic_fingerprint`. Any difference gives
   `expectation_mismatch`.
4. Require approval decision `approve`. Match its `id` to the receipt's
   `authority.approver_ref` and its `delegation_ref` to
   `authority.delegation_ref`. Match its `action_id` and
   `semantic_fingerprint` to the expected ID and recomputed hash.
   Failure gives `approval_not_bound`. The ID distinguishes repeated
   occurrences of an otherwise identical call.
5. Require the delegation ID to match the reference and its sole approver
   to match the approval's `approver`. Match path, operation, target,
   currency and scale exactly. Compare values as integers of arbitrary
   precision and require amount ≤ limit and `evaluated_at < expires_at`.
   Failure gives `approver_out_of_scope`.
6. Each approval is single-use. If the receiver supplies the set
   `seen_approval_ids` as an array of distinct IDs and it contains this
   approval ID, return `approval_replayed`.
7. If mapped, require the comparison below to succeed. Return its failure
   code on failure. Otherwise return `ok`.

Omitting the set skips replay detection. An empty set checks against no
prior uses. The verifier reads a snapshot and never consumes an approval.
A receiver enforcing one use must atomically check and record successful
consumption in durable state across concurrent requests.

## Optional readback meaning

Declare [a mapping](../test-vectors/receiver-2/mapped.json) in the receiver
document. The receiver chooses the resource schema, minor-unit scale and
expected status independently of the issuer.

```json
{
  "readback_mapping": {
    "target": "/target",
    "amount_minor": "/amount/value",
    "currency": "/amount/unit",
    "status": "/status",
    "expected_status": "refunded"
  }
}
```

Use four nonempty [RFC 6901 JSON Pointers](https://www.rfc-editor.org/rfc/rfc6901.html#section-4)
in string form. Decode `~1` before `~0`, follow only own members, and use
zero-based minimal unsigned decimal array indices. An invalid declaration
fails receiver validation. With no mapping retain the previous result,
return `readback_meaning: not_checked` and state explicitly why. Skip with a
reason also if r1 fails or the mapping or expected fields are unusable.

Use exactly the bytes whose digest r1 checked, read once. Parse with r1
payload limits and strict JSON rules, allowing whitespace and arbitrary
member order. Unparseable input gives `invalid_readback`. Compare the
resolved target, currency and status as exact strings with the expected
target, amount unit and `expected_status`. Compare the minor amount against
`amount.value` as a minimal unsigned decimal string or equal safe JSON
integer. Never rescale or round. The declared path must already denote
minor units at the expected scale. This comparison does not interpret
additional fields such as a resource scale, original payment ID or timestamp.
A missing path, wrong type or unequal value gives `readback_mismatch`.
Report `ok` only for four matches. Report the comparison independently
even when a different approval check fails and the expected terms are usable.

## Interpretation

An `ok` expectation shows that the receipt matches the expected call and
the referenced approval is bound and in scope under the supplied records
at the chosen time. This check verifies no approval or delegation signature.
It establishes no authenticity beyond independently verified signatures
or trusted inputs. It cannot establish human intent, movement of funds,
safe execution, freshness of the records or truth of the readback.

## Optional evidence after the call

[Receiver revision r3](receiver-3.md) takes separate files for a case total,
historical status and checkpoint evidence. The expected amount and delegation
limit retain their e1 representation. A receiver can explicitly apply that
limit across a case. Keep the e1 evaluation time distinct from dispatch,
signing and each status evaluation. These findings leave e1 and r1 intact.
