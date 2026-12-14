# Receiver cases r3

Run from the project root. All data are synthetic. Use `node tools/case-runner.mjs CASE_ID`
for a report with input hashes, codes and sentences. The [case index](cases.json)
has ten grant cases, ten historical status cases and ten sequence or inclusion
cases. The [profile](../../profiles/receiver-3.md) defines the trust boundaries.

## Cumulative amount

`grant-first` and `grant-second` use different approved occurrences.
The second includes the first posting and exceeds the grant by 1,000 cents.
In `grant-other-case` the same history contributes zero. In `grant-repeated`
two observations of one USD 15 posting contribute 1,500 cents once.

```sh
r=test-vectors/receiver-3
node tools/expect-check.mjs "$r/second.json" "$r/second-receiver.json" "$r/trust.json" "$r/second-readback.json" \
  --budget "$r/budget.json" --postings "$r/postings.json"
```

Expect exit 1 with `cumulative_over_grant`. Replace `postings.json` with
`repeated.json` for exit 0. Omitting `--postings` gives `history_absent`.

## Historical status

```sh
e=test-vectors/ambit-expectation-v1
r=test-vectors/receiver-3
node tools/expect-check.mjs "$e/valid-hybrid.json" test-vectors/receiver-2/mapped.json "$e/trust.json" "$e/refund-readback.json" \
  --dispatch "$r/dispatch.json" --status "$r/status.json" --later "$r/later.json"
```

Approval, dispatch and signing occurred at 1797242400, 1797242450 and
1797242460. The later snapshot records a key compromise effective at
1797242455 and learned at 1797246500. Expect the original `valid_at_dispatch`,
a separate `key_revoked_before_signing` and exit 1. Without `--later`, expect
exit 0. `status-rotation` keeps the old hybrid pin after the first key expires.

## Witnessed sequence and TRACE membership

```sh
e=test-vectors/ambit-expectation-v1
r=test-vectors/receiver-3
node tools/expect-check.mjs "$e/valid-hybrid.json" test-vectors/receiver-2/mapped.json "$e/trust.json" "$e/refund-readback.json" \
  --range "$r/range.json" --checkpoint "$r/checkpoint.json"
v=test-vectors/ambit-receipt-v1/fixed
node tools/expect-check.mjs "$v/valid-hybrid.json" test-vectors/receiver-2/cited.json "$v/trust.json" "$v/refund-readback.json" \
  --trace examples/citations/trace-v0.2.json --anchor "$r/anchor.json" --proof "$r/proof.json"
```

Both return exit 0. The first uses envelope digests in order from `first.json`,
the e1 hybrid control and `second.json`. The second uses the c1 TRACE record
that cites the USD 73 r1 control. No parent authentication runs here.

| Local native cross-check at the [pinned revisions](../../profiles/receiver-3.md#source-pins) | Result |
| --- | --- |
| CLL `verify_checkpoint_cose_offline` and `core.verify_range` | Three leaves, four MMR nodes, positions 1–3 verified. |
| Capsule `verify_witness_receipts` with the receiver directory | The witness receipt at index 1 of 3 passed. Substituting the wrong witness key failed. |
| TRACE `trace_tests.inclusion.verify_inclusion` | The citation at index 1 of 2 passed. Changing only the index to 0 failed. |

The checkpoint commits to digest bytes. The fixture uses the CLL checkpoint
and Capsule witness mechanism directly, without constructing Capsule action
records. The TRACE anchor is a local receiver pin. Neither example contacts
a service or demonstrates independent key custody.
