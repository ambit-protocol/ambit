"""Internal, offline cross-check of the two optional suites. Run with Python -B."""
from pathlib import Path
from types import SimpleNamespace

from jsonschema import Draft202012Validator
import verify as r1

root = Path(__file__).resolve().parents[2]
fixed = root / 'test-vectors/ambit-receipt-v1/fixed'
inputs = root / 'test-vectors/ambit-expectation-v1'
examples = root / 'examples/citations'
schema = r1.decode((root / 'profiles/ambit-expectation-v1.schema.json').read_bytes())
Draft202012Validator.check_schema(schema)
validate = Draft202012Validator(schema)


def read(path):
    return r1.decode(path.read_bytes())


def receipt(folder, file, swap):
    readback = fixed / 'wrong-readback.json' if swap else folder / 'refund-readback.json'
    return r1.verify(SimpleNamespace(format=r1.V1, require_hybrid=False, file=folder / file,
                                     trust=folder / 'trust.json', readback=readback))


def expectation(payload, receiver):
    if receiver.get('approval') is None:
        return 'missing_approval'
    if receiver.get('delegation') is None:
        return 'missing_delegation'
    if not validate.is_valid(receiver):
        return 'invalid_expectation'
    action = receiver['action']
    terms = action['semantics']
    fingerprint = r1.sha(r1.canonical(dict(tool_path=action['tool_path'], semantics=terms)))
    if payload['decision'] != 'allow' or payload['action'] != dict(action, semantic_fingerprint=fingerprint):
        return 'expectation_mismatch'
    approval = receiver['approval']
    if (payload['authority'] != dict(approver_ref=approval['id'], delegation_ref=approval['delegation_ref'])
            or approval['decision'] != 'approve' or approval['action_id'] != action['id']
            or approval['semantic_fingerprint'] != fingerprint):
        return 'approval_not_bound'
    grant = receiver['delegation']
    price, limit = terms['amount'], grant['limit']
    if (grant['id'] != approval['delegation_ref'] or grant['approver'] != approval['approver']
            or grant['tool_path'] != action['tool_path'] or receiver['evaluated_at'] >= grant['expires_at']
            or any(grant[k] != terms[k] for k in ('operation', 'target'))
            or any(limit[k] != price[k] for k in ('scale', 'unit'))
            or int(price['value']) > int(limit['value'])):
        return 'approver_out_of_scope'
    if approval['id'] in receiver.get('seen_approval_ids', []):
        return 'approval_replayed'
    return 'ok'


def check_expectation(case):
    data = read(inputs / 'receiver.json')
    if 'remove' in case:
        del data[case['remove']]
    for path, value in case.get('set', {}).items():
        *parents, key = path.split('.')
        obj = data
        for name in parents:
            obj = obj[name]
        obj[key] = value
    file = case.get('receipt', 'valid-hybrid.json')
    code = receipt(inputs, file, case.get('swap'))
    if code != 'ok':
        return code, 'not_checked'
    payload = r1.decode(r1.binary(read(inputs / file)['payload']))
    return code, expectation(payload, data)


def citation(case):
    malformed = ['malformed', 'not_checked', 'not_checked']
    trace = case['kind'] == 'trace'
    parent = read(examples / ('trace-v0.2.json' if trace else 'capsule-07.json'))
    pointer, = parent['references']
    pointer.update(case.get('set', {}))
    if not all(map(r1.ref, pointer.values())):
        return malformed
    digest = pointer['digest']
    if trace:
        if pointer['rel'] != r1.V1 or not digest.startswith('sha256:') or not r1.digest(digest[7:]):
            return malformed
        if (pointer['resolver'], pointer['id']) != ('test-resolver', 'refund-001'):
            return ['ok', 'unresolved', 'not_checked']
        digest = digest[7:]
    else:
        if case.get('no_declaration') or pointer['type'] != r1.V1:
            return ['ok', 'reference_type_unresolved', 'not_checked']
        if pointer['digest_alg'] != 'SHA-256' or not r1.digest(digest):
            return malformed
    raw = (fixed / 'valid-hybrid.json').read_bytes()
    if r1.sha(raw + (b' ' if case.get('append_space') else b'')) != digest:
        return ['ok', 'digest_mismatch', 'not_checked']
    return ['ok', 'ok', receipt(fixed, 'valid-hybrid.json', case.get('swap'))]


if __name__ == '__main__':
    for path, pin in read(root / 'MANIFEST.json')['sha256'].items():
        r1.check(r1.sha((root / path).read_bytes()) == pin)
    for folder, check in [(inputs, check_expectation), (examples, citation)]:
        cases = read(folder / 'cases.json')
        for case in cases:
            actual = check(case)
            expected = case['expected']
            if folder == inputs:
                expected = (case.get('r1', 'ok'), expected)
            if actual != expected:
                raise ValueError((case['id'], actual, expected))
        print(folder.name, len(cases), 'passed')
