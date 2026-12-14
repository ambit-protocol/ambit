# Artifact-type declaration for ambit-receipt-v1, revision 1

The Capsule -07 example normatively selects this declaration by the SHA-256
pin in [the citation guide](README.md). Acceptance is receiver policy.

The artifact type is exactly `ambit-receipt-v1`. Its sole digest context
is the complete raw [Receipt v1](../../profiles/ambit-receipt-v1.md) DSSE
envelope file, from the first through the last byte. Include the signature
array, all whitespace and any final newline. Apply no JSON serialization,
payload decoding, text conversion or newline processing before hashing.
External trust and readback files are separate inputs.

Use `digest_alg` equal to `SHA-256`. Encode the 32 digest bytes as exactly
64 lowercase hexadecimal characters in `digest`, without a prefix or
purpose label. The identity is the triple of type, algorithm and digest.
A match establishes byte agreement alone. Verify the child separately.
