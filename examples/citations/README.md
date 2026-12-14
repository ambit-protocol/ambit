# Two offline citations, revision c1

Both synthetic parents cite the same [r1 hybrid receipt](../../test-vectors/ambit-receipt-v1/fixed/valid-hybrid.json)
for USD 73.00. Its complete envelope has SHA-256
`74ab31a64d9b1f5f6981f1466a9cd9dd542fb0b72c1fee3cc9047127c09c978d`.
Run these commands from the project root.

```sh
node tools/cite-check.mjs trace
node tools/cite-check.mjs capsule
node tools/cite-check.mjs capsule --no-declaration
```

The first two return `{"pointer":"ok","digest":"ok","child":"ok"}`.
The third returns `{"pointer":"ok","digest":"reference_type_unresolved","child":"not_checked"}`.

**Each project's own verifier checks the parent and its signature.**
The offline example checks only the pointer shape for these single-entry
examples. It checks the reference against raw child bytes, then runs r1 on
those same bytes with fixed synthetic trust and a separate readback.
A pointer can be well formed even after a digest edit. Neither resolution
nor child verification changes the parent's assurance.

The optional positional arguments after the kind are `PARENT ENVELOPE READBACK`,
in order. Omitted files use the bundled examples. Supply local test files
only. The checker never dereferences a URI or takes a filename from a parent.
Exit 0 includes informational non-resolution, exit 1 reports a malformed
pointer or a failed digest or child check, and exit 2 reports usage or file
errors. Inspect all three fields before relying on a child.

| [Case](cases.json) | Pointer | Reference digest | Child |
| --- | --- | --- | --- |
| Either control | ok | ok | ok |
| Malformed digest syntax | malformed | not_checked | not_checked |
| B19, replace digest with a well-formed zero digest | ok | digest_mismatch | not_checked |
| B15, append one space to the envelope | ok | digest_mismatch | not_checked |
| Swap readback alone | ok | ok | digest_mismatch |
| Capsule type outside receiver policy | ok | reference_type_unresolved | not_checked |
| Unknown TRACE resolver or ID | ok | unresolved | not_checked |

The [15 cases](cases.json) apply `set` to the first reference, `append_space`
adds one byte (0x20), `swap` selects r1's `fixed/wrong-readback.json`, and
`no_declaration` withholds local acceptance without changing the parent.
Expected arrays follow the column order above. Run `node --test test/receiver.test.mjs`.

## Field and source pins

| Source | Revision | SHA-256 of specification file |
| --- | --- | --- |
| TRACE `spec/trace-v0.2.md` §3.1.2 | `9cf7c2e1463f7f436a975684bcb81691544078f2` | `4f0ade5b4d5b47847cc81f5740836432691d28609c8b7ab4d92327309122c539` |
| Capsule `spec/draft-mih-scitt-agent-action-capsule-07.md` §5.5.5 | `c642cae462fbb57a75029739f9e6f7fa56539d58` | `d8b1723973ca5f78c072a0dc039a80f79433e26921a6a72df0062ac83c225ff8` |

- [TRACE v0.2](trace-v0.2.json) uses `references[]` with the local, unregistered
  `rel` value `ambit-receipt-v1`. The test resolver maps only
  `(test-resolver, refund-001)` to the selected envelope. This example requires
  `digest` with the `sha256:` prefix and omits optional `retention`.
- [Capsule -07](capsule-07.json) uses the draft's specified wire values
  `spec_version: draft-mih-scitt-agent-action-capsule-05` and
  `format_version: "4"`. The typed identity in `references[]` consists of
  `type`, `digest_alg` and `digest`. This example normatively selects
  [artifact-type declaration revision 1](ambit-receipt-v1.md) by SHA-256
  `3077228203fba48cacb7708208ffc790fadf0ce08a5a6f7ac677c3987d65c148`.
  A missing, changed or unaccepted declaration leaves the reference
  unresolved for lack of context. No registry lookup occurs.

## Local parent verification

I ran the following from the project root with Python 3.14.6, both source
trees above on the import path, and `capsule-emit` 0.21.0 for the COSE
producer check. These tools are external to the offline suite. The separate
public keys below are test pins. Neither key establishes a real-world identity.

```python
from pathlib import Path
import json, base64, agentrust_trace as t
from agent_action_capsule import verify, compute_capsule_id
from capsule_emit.keys import verify_producer
from cryptography.exceptions import InvalidSignature

def get(name):
    return json.loads((Path('examples/citations') / name).read_bytes())

record, key = get('trace-v0.2.json'), get('trace-key.jwk')
print(t.verify_record(record, key).trusted_key_thumbprint)
record['references'][0]['digest'] = 'sha256:' + '0'*64
try:
    t.verify_record(record, key)
except InvalidSignature:
    print('TRACE mutation rejected')
else:
    raise AssertionError()

c, proof = get('capsule-07.json'), get('capsule-proof.json')
def producer(c):
    return verify_producer(compute_capsule_id(c), base64.b64decode(proof['cose_sign1']))

r = verify(c)
print(r.ok, [f.code for f in r.findings])
assert r.ok and producer(c).ok and producer(c).public_key.hex() == proof['ed25519']
c['references'][0]['digest'] = '0'*64
assert not verify(c).ok and not producer(c).ok
print('Capsule mutation rejected')
```

TRACE accepted the original and raised `InvalidSignature` on the edit.
Capsule Class 1 and the Ed25519 producer check passed on the original.
Class 1 reported `unknown_registry_value` for the example effect type and
`reference_type_unresolved` for the external artifact, both informational.
The edit broke the carried Capsule ID, and the original COSE proof failed
against the recomputed ID. Local acceptance of the pinned type is a separate
receiver choice. These results are local interoperability checks.
