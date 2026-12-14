# SPDX-License-Identifier: Apache-2.0
"""Optional fixture capture only. Run with the pinned native projects on PYTHONPATH."""
import dataclasses
import hashlib
import json
import sys
import time
from pathlib import Path

from agentrust_trace import verify_record
from agent_action_capsule import verify
from agent_action_capsule.producer_envelope import verify_producer_envelope
from cryptography.exceptions import InvalidSignature

here = Path(__file__).resolve().parent
root = here.parents[1]
examples = root / "examples/citations"
pins = json.loads((root / "MANIFEST.json").read_bytes())["sources"]
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
producer = "1577cb3371ba5500e1050aed6193d203c70bb80f551d4699cd5a57d146cfac98"
trace_parent = dict(kty="OKP", crv="Ed25519", x="miKgYVosg5fZPOujxEKQvrpj5Rcv-GwJZjUQH5_f6l0")


def digest(data):
    return hashlib.sha256(data).hexdigest()


def save(name, obj):
    (out / name).write_text(json.dumps(obj, indent=2, default=bytes.hex) + "\n")


def capture(name, kind, data, key=None, body=None):
    if kind == "trace":
        verifier = "agentrust_trace.verify_record"
        try:
            checked = verify_record(json.loads(data), key, now=1797246982, max_age_seconds=None)
            raw = dataclasses.asdict(checked)
            ok = True
        except InvalidSignature as error:
            raw = dict(error=type(error).__name__, message=str(error))
            ok = False
    else:
        verifier = "agent_action_capsule.producer_envelope.verify_producer_envelope"
        capsule = json.loads(body)
        checked = verify(capsule)
        envelope = verify_producer_envelope(capsule["capsule_id"], data)
        raw = dict(body=dataclasses.asdict(checked), body_sha256=digest(body),
                   envelope=dataclasses.asdict(envelope), pinned_public_key=producer)
        ok = (checked.ok and envelope.ok and envelope.signature_checked
              and envelope.public_key == bytes.fromhex(producer))
    save(name + ".result.json", dict(type=kind, verifier=verifier, sha=pins[kind],
         input_sha256=digest(data), result="verified" if ok else "invalid", time=int(time.time())))
    save(name + ".raw.json", raw)


trace = (examples / "trace-v0.2.json").read_bytes()
pin = json.loads((examples / "trace-key.jwk").read_bytes())
capsule = (here / "capsule.cose").read_bytes()
body = (examples / "capsule-07.json").read_bytes()
for suffix, record, cose in [
    ("ok", trace, capsule),
    ("bad-child", (here / "trace-invalid.json").read_bytes(), (here / "capsule-invalid.cose").read_bytes()),
    ("changed-bytes", trace + b" ", capsule + b" "),
]:
    capture("X-AT-" + suffix, "trace", record, key=pin)
    capture("X-AC-" + suffix, "capsule", cose, body=body)

# Independent native parent controls. The shared Capsule is the X-AC-ok pair.
for name in ["X-TA-bad-child", "X-shared"]:
    capture(name, "trace", (here / (name + ".json")).read_bytes(), key=trace_parent)
capture("X-CA-bad-child", "capsule", (here / "X-CA-bad-child.cose").read_bytes(),
        body=(here / "X-CA-bad-child.json").read_bytes())
