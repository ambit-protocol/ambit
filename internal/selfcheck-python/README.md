# Local portability check

This internal copy adds a direct readback input to the existing Python
verifier and checks e1 and c1 independently of the Node implementation.
It uses the shared JSON Schema for receiver shape and reads only trusted
suite data. It targets these vectors and does not verify parent signatures.
It provides no evidence of external review. The package excludes this folder.

From the project root, with Python 3.14.6, cryptography 51.0.1 and jsonschema
4.26.0 already available, run the following offline.

```sh
node test-vectors/ambit-receipt-v1/check.mjs -- python3 -B internal/selfcheck-python/verify.py
python3 -B internal/selfcheck-python/check.py
```
