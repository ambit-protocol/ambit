#!/bin/sh
# SPDX-License-Identifier: Apache-2.0
# Run offline from the Ambit repository root.
set -eu
exec node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { sha256 } from './src/protocol.mjs'
import { AMBIT_FORMAT } from './src/verify.mjs'
import { runCase } from './tools/case-runner.mjs'
import { describe } from './tools/reasons.mjs'

const root = 'interop/oidf-aiim-agentic-commerce/'
const inputs = root + 'inputs/'
const runs = root + 'runs/'
const read = path => JSON.parse(readFileSync(path))
const pretty = value => JSON.stringify(value, null, 2) + '\n'

assert.ok(parseInt(process.versions.node, 10) >= 24, 'Use Node 24 or later')
const recordedNode = 'v24.22.0'
const hashes = Object.entries(read(inputs + 'sha256.json'))
for (const [path, digest] of hashes) {
  assert.equal(sha256(readFileSync(inputs + path)), digest, path)
}
console.log('Node', process.version, '· verified', hashes.length, 'input hashes')

function cli(tool, args, allowed) {
  const child = spawnSync(process.execPath, ['tools/' + tool, ...args], { encoding: 'utf8' })
  if (child.error) throw child.error
  if (!allowed.includes(child.status)) throw Error(tool + ' failed: ' + child.stderr)
  return child.stdout
}

const reports = new Map()
function purchase(id, options = [], name = id) {
  const dir = inputs + id + '/'
  // For unknown outcomes the receiver skips the readback loader.
  const args = [dir + 'receipt.json', dir + 'receiver.json', inputs + 'trust.json',
    dir + 'readback.json', '--query', dir + 'query.json']
  for (const option of options) args.push('--' + option, dir + option + '.json')
  // Exit 1 reports an unmet check. Invocation errors exit 2.
  const raw = cli('expect-check.mjs', args, [0, 1])
  reports.set(name, raw)
  reports.set('checks/' + name.split('/').pop(), pretty(describe(JSON.parse(raw), AMBIT_FORMAT)))
}

function replayA(after) {
  const name = 'after-' + after
  purchase('lost-a', [], 'replays/' + name)
  assert.equal(reports.get('replays/' + name), reports.get('lost-a'))
  assert.equal(reports.get('checks/' + name), reports.get('checks/lost-a'))
  console.log('Attempt A unchanged after', after)
}

purchase('original-limit', ['budget', 'postings'])
purchase('fresh-approval', ['budget', 'postings', 'history', 'dispatch', 'status'])
purchase('late-revision')
purchase('revoked-hop', ['dispatch', 'status'])
purchase('lost-a')
purchase('retry-b', ['history'])
replayA('retry-b')
purchase('separate-q', ['history'])
replayA('separate-q')
purchase('deny-only')
replayA('deny-only')
purchase('merchant-only')
// Early Node 24 releases lack import.meta.main, which guards the case-runner CLI.
reports.set('no-rail', pretty(runCase('no-rail')))

// Compare only after all verifiers have finished. Case 6 checks the two probes.
for (const row of read(root + 'expected-verdicts.json').cases) {
  for (const [id, expected] of Object.entries(row.runs)) {
    const raw = JSON.parse(reports.get(id))
    const checks = raw.checks ?? JSON.parse(reports.get('checks/' + id))
    const actual = {}
    for (const [name, finding] of Object.entries(checks)) {
      if (finding.applicable) actual[name] = finding.code
    }
    if ('expectation' in raw) actual.expectation = raw.expectation
    assert.deepEqual(actual, expected, 'Case ' + row.case + ' / ' + id)
  }
  console.log('Case', row.case, '· receiver codes match for', Object.keys(row.runs).join(', '))
}

if (process.version !== recordedNode) {
  // Compare raw text so even formatting changes outside the version fail.
  const path = runs + 'no-rail.json'
  const normalize = (text, version) => text.replace(`"node": "${version}"`, '"node": "<version>"')
  assert.equal(normalize(reports.get('no-rail'), process.version),
    normalize(readFileSync(path, 'utf8'), recordedNode), path + ' differs beyond the Node version')
  reports.delete('no-rail')
  console.log(`Note: Only the Node version differs in no-rail.json (${process.version} vs ${recordedNode}). Kept the committed file.`)
}

for (const dir of ['checks', 'replays']) mkdirSync(runs + dir, { recursive: true })
for (const [name, contents] of reports) writeFileSync(runs + name + '.json', contents)
console.log('Wrote', reports.size, 'reports to', runs)
JS
