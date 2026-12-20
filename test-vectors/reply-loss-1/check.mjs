// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runCase } from '../../tools/case-runner.mjs';

const vectors = JSON.parse(readFileSync(new URL('cases.json', import.meta.url), 'utf8'));
const { controls, target, events, cases } = vectors;
assert.equal(vectors.synthetic, true);

// Exercise the original verifiers on their own inputs, separately from the model.
for (const [id, expected] of Object.entries(controls)) {
  const { checks } = runCase(id);
  for (const [field, code] of Object.entries(expected)) {
    assert.equal(checks[field].code, code, id + ' ' + field);
  }
}

// One target, one current revision per refund. The target records are assumed
// independent for this simulation. Event order is the order of observation.
const approvals = new Map(target.approvedRefunds.map(row => [row.order, row]));
assert.equal(approvals.size, target.approvedRefunds.length);
assert.equal(new Set(target.approvedRefunds.map(row => row.approval)).size, approvals.size);
const matches = (row, terms) => row.order === terms.order && row.revision === terms.revision
  && row.payee === terms.payee && row.usdCents === terms.usdCents;

function readback(slots, event) {
  const slot = slots.find(row => row.id === event.registration);
  if (!slot || slot.attempt !== event.attempt || slot.state !== 'pending') return 'MISMATCH';
  if (event.status === 'posted') {
    if (!event.posting || event.ledger?.id !== event.posting
        || !matches(event.ledger, approvals.get(slot.order))) return 'MISMATCH';
    slot.state = 'posted';
    return 'POSTED';
  }
  if (event.status !== 'not_executed' || event.posting || event.ledger) return 'MISMATCH';
  if (event.closed !== true) return 'UNRESOLVED';
  slot.state = 'released';
  return 'RELEASED';
}

function observe(slots, event) {
  if (event.kind === 'target_readback') return readback(slots, event);
  const terms = approvals.get(event.order);
  if (!terms || !matches(event, terms) || event.approval !== terms.approval) return 'MISMATCH';
  const slot = slots.find(row => row.order === event.order);
  if (event.kind === 'reply_lost') {
    assert.equal(slot.attempt, event.attempt);
    assert.equal(slot.state, 'pending');
    return 'UNRESOLVED';
  }
  assert.equal(event.kind, 'request');
  if (slot?.state === 'posted') return 'REJECT_DUPLICATE';
  if (slot?.state === 'pending') return 'HOLD';
  if (slots.some(row => row.attempt === event.attempt)) return 'MISMATCH';

  // Admission occupies the single registration immediately. No write is sent.
  const reservation = { attempt: event.attempt, state: 'pending' };
  if (slot) Object.assign(slot, reservation);
  else slots.push({ id: 'slot-' + terms.order, order: terms.order, revision: terms.revision, ...reservation });
  return 'ACCEPT';
}

for (const [id, steps] of Object.entries(cases)) {
  const slots = target.registrations.map(row => ({ ...row, state: 'pending' }));
  assert.equal(new Set(slots.map(row => row.order)).size, slots.length);
  assert.equal(new Set(slots.map(row => row.id)).size, slots.length);
  for (const slot of slots) assert.equal(slot.revision, approvals.get(slot.order).revision);
  for (const [name, expected] of steps) {
    assert.equal(observe(slots, events[name]), expected, id + ' ' + name);
  }
}

const count = group => Object.keys(group).length;
assert.equal(count(controls), 11);
assert.equal(count(cases), 11);
console.log(`reply-loss-1: ${count(cases)}/11 scenarios and ${count(controls)}/11 existing controls passed`);
