# Receiver checks after dispatch · revision r3

The three rules are optional. Request them independently on an [e1](ambit-expectation-v1.md)
call. Keep r1, e1 and each additional code separate. Stop on any r1 code
other than `ok` and report requested checks as `not_checked`. Omit unrequested
checks. These rules read snapshots and never write state or fetch evidence.

Use strict r1 JSON limits for each input, reject duplicate names and require
minimal safe JSON integers. Times are nonnegative Unix seconds. All objects
are closed. References are nonempty strings compared exactly. SHA-256 values
are lowercase hex, with a prefix only where specified. The receiver authenticates
its own sources, time evidence, completeness declarations and pins. A label
alone cannot establish provenance. [Runnable examples](../test-vectors/receiver-3/README.md)
show the file shapes.

## R1 · Cumulative amount

The receiver opts into applying the delegation limit to a business case across
operations. Require e1 call, approval and delegation checks, except for
the single-action ceiling. An action above that ceiling can independently
produce `approver_out_of_scope` and `cumulative_over_grant`. The expected
call may use the [r2 RAR mapping](receiver-cases.md#granted-terms). The RAR
amount specifies this call. The separate delegation supplies the aggregate
limit. Neither the receipt nor a prior posting chooses that limit.

- [Budget](../test-vectors/receiver-3/budget.json) binds `action_id` to this
  occurrence and `grant_id` to the delegation ID. The receiver supplies its
  own `case_key` and the grant's true start `valid_from`. The required window
  runs from that start through e1 `evaluated_at` inclusive.
- [History](../test-vectors/receiver-3/postings.json) covers prior committed
  postings across operations. Require `complete: true`, `from` at or before
  the required start and `through` at or after the end. Each row of
  `postings` has `case_key`, `grant_id`, `action_id`, `posting_id`, time `at`
  within the supplied window and an e1 `amount`. The receiver supplies a cut
  immediately before this occurrence, including any earlier same-second postings.
- Validate rows, then select this case, grant and required interval. Reject
  the current occurrence in prior history. Require the limit's currency and
  scale throughout the selection. Count each resource posting ID once.
  Observations can differ in time but must agree on action ID and amount.
  Sum unsigned minor-unit strings exactly, including this action once, with
  no rounding, conversion or fixed-width overflow.

Absent history gives `history_absent`. Inadequate coverage, unusable terms,
wrong scope, invalid rows, conflicts or mixed units give `history_incomplete`.
A currency or scale mismatch sets `cumulative_reason` to `currency` and
withholds the sum. Only a complete comparison returns `within_grant` (including
equality) or `cumulative_over_grant`. Report the distinct prior count, total
minor units as a string and limit. This calculation cannot reserve an amount
or detect concurrent operations outside the supplied cut.

## R2 · Historical status

The [dispatch record](../test-vectors/receiver-3/dispatch.json) identifies
the exact r1 envelope by `envelope_sha256`. Supply the independently determined
ordered, nonempty, distinct `hop_ids` ending at the receipt's delegation
reference, `approved_at` no later than dispatch, and `dispatch` and `signing`
events. Each event has `at`, `source` and a time evidence classification.
Signing time applies to the full signer set. An issuer claim alone cannot
date a receipt relative to a compromise.

The [status snapshot](../test-vectors/receiver-3/status.json) records a policy
version in `policy`, its `evaluated_at`, and `complete_through` equal to that
evaluation time. Both events must have occurred by then. Require one row per
hop in `hops` and one per protected key ID in `keys`, in their respective
orders. Each row supplies `id`, status `source`, a nonempty interval
`[valid_from, expires_at)` and `revocations` (possibly empty). Each revocation
has `effective_at`, `known_at`, `source` and time evidence. The receiver
must have learned of the event by the snapshot time. Never substitute
notice time for the effective cutoff.

1. An absent, stale, malformed or mismatched snapshot, invalid chronology,
   omitted member or use before validity gives `status_unavailable`.
   At each event require `time_evidence: "independent"` under receiver policy.
   Missing or other evidence, or a time source named `issuer` or equal to
   the receipt issuer, gives `status_time_unproven`. Check dispatch, signing,
   then the rows and their events in order. Stop at an evidence failure.
2. Check every hop and key at dispatch and every key at signing. Revocation
   is effective at equality. A key revoked by signing gives
   `key_revoked_before_signing`. Otherwise a hop or key revoked by dispatch
   gives `revoked_before_dispatch`. Expiry at either required check gives
   `expired_before_dispatch`. Apply those codes in that priority order.
3. Otherwise return `valid_at_dispatch`. Later rotation or expiry alone
   does not invalidate historical use. r1 still needs an independently
   retained old pin. Status cannot restore an untrusted signature.

Keep `status` from the original snapshot. For a [later snapshot](../test-vectors/receiver-3/later.json)
require a strictly later evaluation time or return `status_unavailable`
for `reevaluation`. Evaluate the same envelope and events independently.
Append the new finding with its snapshot hash, policy and evaluation time.
Never overwrite a stored finding. This rule checks timing under a supplied
path and policy. The receiver still validates the delegation chain and its
scope and authenticates the evidence behind each classification.

## R3 · Witnessed sequence

Use the [receiver range](../test-vectors/receiver-3/range.json) and
[external checkpoint](../test-vectors/receiver-3/checkpoint.json).
This adapter supports the pinned Python CLL and Capsule **cll** witness
binding described [below](#source-pins). It consumes a first checkpoint
and complete digest list. It makes no continuity or fork-detection claim.

1. Pin `log_id`, distinct raw Ed25519 public keys `log_key` and
   `witness_key` in hex, exact HTTPS `witness_url` and `checkpoint_sha256`
   over the decoded COSE bytes independently. Choose an inclusive one-based
   `first_seq` and `last_seq` inside the checkpoint. Compute `presented`
   from the received envelope bytes in observed order, one SHA-256 per
   position. Never copy that list from the sender's commitment.
2. Require the full `body_digests` list in committed order. Each CLL body
   digest is SHA-256 of an entire r1 envelope. Recompute the MMR peaks.
   Hash each raw digest prefixed by byte 00. Hash each adjacent equal-height
   pair as the one-based postorder node position in eight big-endian bytes
   followed by left and right hashes. Count leaves and parents in `mmr_size`.
   Fold peaks right to left by hashing accumulator then left peak for `root`.
3. Require the exact `checkpoint` shape in the example, `prev_size` zero,
   `prev_root` empty, UTC whole-second `timestamp` ending in Z, and unpadded
   base64url `cose`. Verify the tagged COSE_Sign1 against the log pin and
   all reconstructed claims. This subset uses the Python encoding, shortest
   definite CBOR, protected labels in order 3 (application/cll-checkpoint+cbor),
   15 (claims 1 and 2 both log ID), 4 (raw log key), 1 (−8), empty unprotected
   map and empty external AAD. Payload fields in order are `kind` (cll-checkpoint),
   `log_size`, `issued_at`, `prev_size`, `commitment` (byte string containing
   the encoded array of peak byte strings) and empty byte string `prev_commitment`.
4. Require one Capsule WitnessRecord in `witnesses`. Check the endpoint
   and `entry_hash`, the double SHA-256 of the canonical JSON checkpoint
   projection (omit `cose` and `witnesses`, add `v: 1` and `kind: "mmr_checkpoint"`,
   hash raw bytes at each stage). Use the raw entry hash as RFC 9162 leaf
   input. Verify `receipt_b64` (canonical standard Base64) under the witness
   pin. Require tagged detached COSE_Sign1 with protected labels 395 (1)
   and 1 (−8) in that order, empty external AAD and unprotected
   `{396: {-1: [proof]}}`. The proof byte string encodes
   `[tree_size, leaf_index, siblings]` with a zero-based index and 1–65535
   leaves. Require the exact path from `witness_path` (hex siblings converted
   to bytes) and verify the signature over the reconstructed RFC 9162 root.
5. Absent evidence gives `no_checkpoint`. The verifier cannot say that
   nothing is missing. Invalid pins, unsupported shapes, malformed evidence
   or failed checks give `checkpoint_untrusted`. Otherwise report
   `receipt_in_range` by locating the exact envelope digest in the trusted
   slice. Absence or a differing multiset of presented digests gives
   `gap_detected`. An equal multiset in a different order gives `reordered`.
   Only membership plus a position-for-position match gives `included`.

The comparison concerns the supplied digest sequence. Only the selected
receipt undergoes r1 verification. No result covers unrecorded actions,
positions outside the interval or the independence of witness custody.

### TRACE membership

Separately, accept a TRACE v0.2 parent with one Ambit reference matching the
envelope digest, an independently pinned [anchor](../test-vectors/receiver-3/anchor.json)
and [proof](../test-vectors/receiver-3/proof.json). Use registry-anchor-v1
ASCII compact JSON of the whole claim including signature, keys sorted by
Unicode code point, with non-ASCII and DEL escaped using lowercase hex.
Verify RFC 9162 inclusion at `leaf_index` with `audit_path` against
`leaf_count` and `merkle_root`. Prefix anchor and path hashes with `sha256:`.
Report `trace_inclusion` as `included`, `checkpoint_untrusted` on failure
or `no_checkpoint` for absent proof or anchor. This establishes membership
only. Parent authentication and range completeness remain separate.

### Source pins

The [manifest](../MANIFEST.json) pins the local source revisions used for
the [CLL checkpoint](https://github.com/action-state-group/checkpointed-local-log/blob/a13b556d22746866197c1b6acfc66d4459d3e6ad/python/checkpoint/cose_wire.py),
[Capsule witness binding](https://github.com/action-state-group/agent-action-capsule/blob/c642cae462fbb57a75029739f9e6f7fa56539d58/python/agent_action_capsule/witness.py),
[COSE receipt](https://github.com/action-state-group/scitt-cose/blob/0699c99eeac1310af1c2f04e459be96c64fffa84/scitt_cose/receipt.py)
and [TRACE inclusion](https://github.com/agentrust-io/trace-spec/blob/9cf7c2e1463f7f436a975684bcb81691544078f2/conformance/src/trace_tests/inclusion.py).
