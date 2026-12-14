"""Internal Receipt v1 vector check. No issuance, key discovery or policy engine."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import sys

from cryptography.exceptions import InvalidSignature, UnsupportedAlgorithm
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ed25519, mldsa

V1 = "ambit-receipt-v1"
MEDIA = "application/vnd.ambit.receipt.v1+json"
SUITES = {"Ed25519": (ed25519.Ed25519PublicKey, 64),
          "ML-DSA-65": (mldsa.MLDSA65PublicKey, 3309)}
STATUS = dict(ok=0, invalid_signature=1, invalid_receipt=2, digest_mismatch=3,
              untrusted_issuer=4, missing_evidence=5, unknown_outcome=6,
              unsupported_algorithm=7, io_error=2)


def check(condition):
    if not condition:
        raise ValueError("invalid input")


def unique(pairs):
    obj = dict(pairs)
    check(len(obj) == len(pairs))
    return obj


def ordered(obj, depth=0):
    if isinstance(obj, (dict, list)):
        check(depth < 64)
        if isinstance(obj, list):
            return [ordered(v, depth + 1) for v in obj]
        return {k: ordered(obj[k], depth + 1)
                for k in sorted(obj, key=lambda s: s.encode("utf-16-be"))}
    if isinstance(obj, str):
        obj.encode("utf-8")
    elif type(obj) is int:
        check(abs(obj) <= 9007199254740991)
    else:
        check(obj is None or type(obj) is bool)
    return obj


def decode(raw):
    check(len(raw) <= 2**20)
    return ordered(json.loads(raw.decode("utf-8"), object_pairs_hook=unique))


def canonical(obj):
    return json.dumps(ordered(obj), ensure_ascii=False, separators=(",", ":")).encode()


def binary(s):
    check(isinstance(s, str) and s)
    data = base64.b64decode(s, validate=True)
    check(base64.b64encode(data).decode() == s)
    return data


def sha(data):
    return hashlib.sha256(data).hexdigest()


def digest(s):
    return isinstance(s, str) and re.fullmatch("[a-f0-9]{64}", s)


def ref(s):
    return isinstance(s, str) and bool(s)


def fields(obj, names):
    check(isinstance(obj, dict) and set(obj) == set(names.split()))


def claims(p):
    fields(p, "profile issuer synthetic action authority decision execution_ref outcome signers")
    check(p["profile"] == V1 and ref(p["issuer"]) and type(p["synthetic"]) is bool)
    a = p["action"]
    fields(a, "id tool_path semantics semantic_fingerprint")
    check(ref(a["id"]) and ref(a["tool_path"]) and digest(a["semantic_fingerprint"]))
    check(isinstance(a["semantics"], dict) and a["semantics"])
    fields(p["authority"], "delegation_ref approver_ref")
    check(all(v is None or ref(v) for v in p["authority"].values()))
    check(p["decision"] in ("allow", "deny", "require_approval"))
    check(p["execution_ref"] is None or ref(p["execution_ref"]))
    out = p["outcome"]
    if out["status"] == "observed":
        fields(out, "status evidence")
        ev = out["evidence"]
        fields(ev, "ref sha256")
        check(ref(p["execution_ref"]) and ref(ev["ref"]) and digest(ev["sha256"]))
    else:
        fields(out, "status reason")
        check(out["status"] == "unknown" and ref(out["reason"]))


def signatures(p, entries, hybrid):
    signers = p["signers"]
    check(isinstance(signers, list) and isinstance(entries, list))
    algs = [s["algorithm"] for s in signers]
    check(algs == list(SUITES) or (not hybrid and len(algs) == 1 and algs[0] in SUITES))
    check(len(entries) == len(signers) == len({s["keyid"] for s in signers}))
    result = []
    for s, item in zip(signers, entries):
        fields(s, "algorithm keyid")
        fields(item, "keyid sig")
        check(digest(s["keyid"]) and item["keyid"] == s["keyid"])
        sig = binary(item["sig"])
        check(len(sig) == SUITES[s["algorithm"]][1])
        result.append(sig)
    return result


def keys_for(p, trust):
    fields(trust, "profile bindings")
    check(trust["profile"] == "ambit-receipt-trust-v1" and isinstance(trust["bindings"], list))
    matches = []
    for b in trust["bindings"]:
        fields(b, "issuer synthetic tool_paths keys")
        paths = b["tool_paths"]
        check(isinstance(paths, list) and paths and all(map(ref, paths)) and len(set(paths)) == len(paths))
        check(isinstance(b["keys"], list) and 1 <= len(b["keys"]) <= 2)
        check(ref(b["issuer"]) and type(b["synthetic"]) is bool)
        ids = []
        for key in b["keys"]:
            fields(key, "algorithm keyid public_key")
            check(key["algorithm"] in SUITES and digest(key["keyid"]))
            ids.append(dict(algorithm=key["algorithm"], keyid=key["keyid"]))
        if (p["issuer"] == b["issuer"] and p["synthetic"] is b["synthetic"]
                and p["action"]["tool_path"] in paths and ids == p["signers"]):
            matches.append(b["keys"])
    check(len(matches) == 1)
    result = []
    for entry in matches[0]:
        der = binary(entry["public_key"])
        check(sha(der) == entry["keyid"])
        key = serialization.load_der_public_key(der)
        check(isinstance(key, SUITES[entry["algorithm"]][0]))
        check(der == key.public_bytes(serialization.Encoding.DER,
                                      serialization.PublicFormat.SubjectPublicKeyInfo))
        result.append(key)
    return result


def historical(args, raw):
    if args.format == "file-sha256":
        if args.digest is None:
            return "missing_evidence"
        check(args.digest.startswith("sha256:"))
        expected = args.digest[7:]
        data = raw
    else:
        doc = decode(raw)
        check(doc["schema_version"] == "cava.receipt.v1")
        if "receipt_hash" not in doc:
            return "missing_evidence"
        expected = doc.pop("receipt_hash")
        data = canonical(doc)
    check(digest(expected))
    return "ok" if sha(data) == expected else "digest_mismatch"


def verify(args):
    if args.format != V1 and args.require_hybrid:
        return "invalid_signature"
    raw = args.file.read_bytes()
    if args.format != V1:
        return historical(args, raw)
    env = decode(raw)
    check(isinstance(env, dict) and set(env) <= {"payload", "payloadType", "signatures"})
    check(env["payloadType"] == MEDIA)
    data = binary(env["payload"])
    p = decode(data)
    check(data == canonical(p))
    claims(p)
    try:
        sigs = signatures(p, env.get("signatures"), args.require_hybrid)
    except BAD_INPUT:
        return "invalid_signature"
    if not args.trust:
        return "untrusted_issuer"
    try:
        keys = keys_for(p, decode(args.trust.read_bytes()))
    except BAD_INPUT:
        return "untrusted_issuer"
    media = MEDIA.encode()
    pae = b"DSSEv1 %d %s %d " % (len(media), media, len(data)) + data
    for key, sig in zip(keys, sigs):
        key.verify(sig, pae)
    a = p["action"]
    semantic = dict(semantics=a["semantics"], tool_path=a["tool_path"])
    if sha(canonical(semantic)) != a["semantic_fingerprint"]:
        return "digest_mismatch"
    if p["outcome"]["status"] == "unknown":
        return "unknown_outcome"
    ev = p["outcome"]["evidence"]
    if getattr(args, "readback", None) is not None:
        return "ok" if sha(args.readback.read_bytes()) == ev["sha256"] else "digest_mismatch"
    mapping = decode(args.evidence_map.read_bytes()) if args.evidence_map else {}
    check(isinstance(mapping, dict))
    if ev["ref"] not in mapping:
        return "missing_evidence"
    filename = mapping[ev["ref"]]
    check(ref(filename) and not Path(filename).is_absolute())
    readback = (args.evidence_map.parent / filename).read_bytes()
    return "ok" if sha(readback) == ev["sha256"] else "digest_mismatch"


BAD_INPUT = (ValueError, TypeError, KeyError, RecursionError)
if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["verify"])
    parser.add_argument("file", type=Path)
    parser.add_argument("--format", choices=[V1, "file-sha256", "cava.receipt.v1"], default=V1)
    parser.add_argument("--trust", type=Path)
    parser.add_argument("--evidence-map", type=Path)
    parser.add_argument("--digest")
    parser.add_argument("--require-hybrid", action="store_true")
    args = parser.parse_args()
    try:
        code = verify(args)
    except BAD_INPUT:
        code = "invalid_receipt"
    except InvalidSignature:
        code = "invalid_signature"
    except UnsupportedAlgorithm:
        code = "unsupported_algorithm"
    except OSError:
        code = "io_error"
    print(json.dumps(dict(format=args.format, code=code), separators=(",", ":")))
    sys.exit(STATUS[code])
