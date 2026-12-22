import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dispatches, mailReward, type MailCmd } from '../shared/outbox'
import { npcs } from '../shared/catalog'
import { newPlayer } from '../server/simActors'
import { mailAct, mailKill } from '../server/outbox'
import { validCommand } from '../server/accounts'
import { World } from '../server/world'

test('dispatches require actual progress and cannot be claimed at a distance or replayed', () => {
  const p = newPlayer('a', 'alpha', 0, 0),
    b = p.body
  const accept = { type: 'mail', op: 'accept', step: 0 } as const
  assert.ok(validCommand(accept))
  for (const invalid of [
    { step: -1 },
    { step: 9 },
    { step: 1.5 },
    { op: 'send', choice: 2 },
    { op: 'report', hits: 20 },
    { op: 'decode', choice: 3 },
  ]) {
    assert.ok(!validCommand({ ...accept, ...invalid }))
  }
  mailAct(p, accept)
  assert.equal(b.mail, undefined)
  b.exhibit = true
  mailAct(p, accept)
  const decode = { ...accept, op: 'decode', choice: 1 } as const
  const report = { ...accept, op: 'report' } as const
  mailKill(p, 1)
  b.zone = 1
  mailAct(p, decode)
  assert.ok(!p.body.mail?.decoded)
  mailKill(p, 1)
  mailKill(p, 1)
  mailAct(p, { ...decode, choice: 0 })
  assert.ok(p.body.mail?.miss)
  mailAct(p, decode)
  mailAct(p, report)
  assert.equal(p.body.mail?.step, 0)
  b.zone = 0
  const before = b.credits
  mailAct(p, report)
  mailAct(p, report)
  assert.equal(b.credits, before + mailReward(0))
  assert.equal(b.gear?.fragments?.[0], 2)
})
test('all nine correspondents, trial gating, two distinct endings and persistence', () => {
  const p = newPlayer('a', 'alpha', 0, 0),
    b = p.body
  b.exhibit = true
  b.quests = {
    registered: 254,
    field: [],
    underground: [],
    talked: 0,
    side: 0,
    decisions: [],
    inspected: 0,
    explored: 0,
    bosses: 0,
  }
  assert.equal(new Set(dispatches.map((d) => d.npc)).size, 9)
  for (const [step, d] of dispatches.slice(0, 8).entries()) {
    b.zone = npcs[d.npc].zone
    mailAct(p, { type: 'mail', step, op: 'accept' })
    b.zone = d.zone
    for (let j = 0; j < d.goal; j++) mailKill(p, b.zone)
    mailAct(p, { type: 'mail', step, op: 'decode', choice: [1, 2, 0, 1, 2, 0, 1, 2][step] })
    b.zone = npcs[d.npc].zone
    mailAct(p, { type: 'mail', step, op: 'report' })
    assert.equal(b.mail?.step, step + 1)
  }
  assert.deepEqual(b.gear?.fragments, Array(8).fill(2))
  b.zone = 3
  const end: MailCmd = { type: 'mail', op: 'send', choice: 0, step: 8 }
  mailAct(p, end)
  assert.equal(b.mail?.step, 8)
  b.trial = {
    stage: 'closed',
    rev: 1,
    firstClearAt: 90000,
    seed: 0,
    startedAt: 80000,
    misses: 0,
    records: [],
  }
  const w = new World()
  w.tick(100000)
  w.join('a', 'alpha', 0, 0)
  const saved = w.save()
  saved.players[0].body = b
  for (const choice of [0, 1]) {
    const game = new World(structuredClone(saved))
    game.join('a', 'alpha', 0, 0)
    game.tick(100000)
    game.act('a', { ...end, choice })
    game.act('a', end)
    const copy = new World(structuredClone(game.save()))
    copy.join('a', 'alpha', 0, 0)
    assert.equal(copy.view('a').me.mail?.ending, choice)
    assert.equal(copy.view('a').me.gear?.originals?.[7], 1)
  }
})
