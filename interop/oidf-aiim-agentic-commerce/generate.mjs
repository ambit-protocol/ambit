// Generate once into a new directory. The local test private key never leaves memory.
import { generateKeyPairSync, sign } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { canonicalJson, sha256 } from '../../src/protocol.mjs'
import { pae } from '../../src/dsse.mjs'
import { AMBIT_FORMAT, AMBIT_PAYLOAD_TYPE as payloadType, AMBIT_TRUST_PROFILE } from '../../src/verify.mjs'

const root = join(import.meta.dirname, 'inputs')
mkdirSync(root)
const digests = {}
function save(name, value) {
  const bytes = Buffer.from(JSON.stringify(value, null, 2) + '\n')
  writeFileSync(join(root, name), bytes, { flag: 'wx' })
  return digests[name] = sha256(bytes)
}

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const der = publicKey.export({ type: 'spki', format: 'der' })
const signer = { algorithm: 'Ed25519', keyid: sha256(der) }
const issuer = 'merchant:shop.example'
const tool_path = 'checkout.purchase'
save('trust.json', {
  profile: AMBIT_TRUST_PROFILE,
  bindings: [{ issuer, synthetic: true, tool_paths: [tool_path],
    keys: [{ ...signer, public_key: der.toString('base64') }] }]
})

const start = Date.parse('2026-12-17T12:00:00Z') / 1000
const expires_at = start + 3600
const money = value => ({ unit: 'GBP', scale: '2', value: String(value) })
const fingerprint = semantics => sha256(canonicalJson({ semantics, tool_path }))
const terms = (purchase_id, revision, shipping) => ({
  purchase_id, revision, operation: 'purchase', target: 'test-payee-17',
  merchant: issuer, payee_role: 'seller', principal: 'buyer:test-10',
  items: [{ sku: 'running-shoes-10', quantity: 1, amount: money(11800) }],
  shipping: money(shipping), amount: money(11800 + shipping), expires_at
})
const mapping = { target: '/target', amount_minor: '/amount/value', currency: '/amount/unit',
  status: '/status', expected_status: 'charged' }

// The request, approval and delegation are receiver inputs, built before issuance.
// Each scenario is isolated except for the explicit A/B links and the Q control.
function issue(name, { purchase, attempt = 'A', approval, grant, limit = 12600,
  revised = false, lost = false, deny = false, budget = false, posted = false,
  status = false, revoked = false, previous = [], offset = 0, seen = [] }) {
  mkdirSync(join(root, name))
  const put = (key, obj) => save(name + '/' + key + '.json', obj)
  const id = purchase + '/' + attempt
  const evaluated_at = start + 100 + offset
  const approved = terms(purchase, 'R1', 800)
  const request = revised ? terms(purchase, 'R2', 1000) : terms(purchase, 'R1', 800)
  const approver = 'buyer:test-10'
  put('receiver', {
    profile: 'ambit-expectation-v1', evaluated_at,
    action: { id, tool_path, semantics: request },
    approval: { id: approval, decision: 'approve', approver, delegation_ref: grant,
      action_id: id, semantic_fingerprint: fingerprint(approved) },
    delegation: { id: grant, approver, tool_path, operation: 'purchase',
      target: 'test-payee-17', limit: money(limit), expires_at },
    seen_approval_ids: seen, readback_mapping: mapping
  })
  if (revised) put('approved-r1', { id, tool_path, semantics: approved })
  const window = { from: start, through: evaluated_at + 60 }
  put('query', { action_id: id, approval_id: approval, operation_id: purchase,
    attempt_ids: [...previous, id], ...window })
  if (posted) put('history', { operation_id: purchase, ...window, complete: true,
    postings: [{ attempt_id: id, posting_id: 'test-post:' + id, at: evaluated_at + 15 }] })
  if (budget) {
    put('budget', { case_key: purchase, grant_id: grant, action_id: id, valid_from: start })
    put('postings', { from: start, through: evaluated_at, complete: true, postings: [] })
  }
  const semantics = terms(purchase, revised ? 'R2' : 'R1', revised ? 1000 : 800)
  const outcome = lost || deny
    ? { status: 'unknown', reason: lost ? 'Response lost after dispatch' : 'No execution evidence for denied request' }
    : { status: 'observed', evidence: { ref: 'merchant-readback:' + id,
      sha256: put('readback', { source: issuer, purchase_id: purchase, attempt_id: id,
        target: 'test-payee-17', amount: money(revised ? 12800 : 12600), status: 'charged' }) } }
  const payload = Buffer.from(canonicalJson({
    profile: AMBIT_FORMAT, issuer, synthetic: true, signers: [signer],
    action: { id, semantics, tool_path, semantic_fingerprint: fingerprint(semantics) },
    authority: { delegation_ref: grant, approver_ref: approval },
    decision: deny ? 'deny' : 'allow', execution_ref: deny ? null : 'dispatch:' + id, outcome
  }))
  const sig = sign(null, pae(payloadType, payload), privateKey).toString('base64')
  const envelope_sha256 = put('receipt', { payloadType, payload: payload.toString('base64'),
    signatures: [{ keyid: signer.keyid, sig }] })
  if (status) {
    const clock = { source: 'test-clock', time_evidence: 'independent' }
    const row = (id, revocations = []) => ({
      id, source: 'test-archive', valid_from: start, expires_at, revocations
    })
    put('dispatch', { envelope_sha256, hop_ids: [grant], approved_at: evaluated_at - 10,
      dispatch: { at: evaluated_at + 10, ...clock }, signing: { at: evaluated_at + 20, ...clock } })
    const events = revoked ? [{ effective_at: evaluated_at + 5, known_at: evaluated_at + 6, ...clock }] : []
    put('status', { policy: 'synthetic-v1', evaluated_at: window.through, complete_through: window.through,
      hops: [row(grant, events)], keys: [row(signer.keyid)] })
  }
}

issue('original-limit', { purchase: 'basket', approval: 'claimed', grant: 'original', limit: 12000, budget: true })
const fresh = { purchase: 'basket', approval: 'step-up', grant: 'step-up-R1' }
issue('fresh-approval', { ...fresh, posted: true, budget: true, status: true })
issue('late-revision', { ...fresh, revised: true })
issue('revoked-hop', { ...fresh, status: true, revoked: true })
issue('lost-a', { purchase: 'P', approval: 'first-P', grant: 'grant-PA', lost: true })
const retry = { purchase: 'P', attempt: 'B', approval: 'fresh-P', grant: 'grant-PB',
  previous: ['P/A'], offset: 120, seen: ['first-P'] }
issue('retry-b', { ...retry, posted: true })
issue('separate-q', { purchase: 'Q', approval: 'only-Q', grant: 'grant-Q', posted: true, offset: 90, seen: ['first-P'] })
// Alternate branch for case 6, never combined with the posting in retry-b.
issue('deny-only', { ...retry, deny: true })
issue('merchant-only', { purchase: 'M', approval: 'only-M', grant: 'grant-M' })
save('sha256.json', digests)
