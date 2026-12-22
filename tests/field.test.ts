import { test } from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../server/world'
import { validCommand } from '../server/accounts'
import { gainXp } from '../server/simActors'

function party(level = 5, zone = 0) {
  const seed = new World()
  seed.tick(100000)
  for (const id of ['alpha', 'bravo', 'charlie']) seed.join(id, id, 0, 1)
  const data = seed.save()
  data.players.forEach((p, i) => {
    while (p.body.level < level) gainXp(p.body, p.body.nextXp)
    Object.assign(p.body, { credits: 1500, x: 0, z: i, zone })
  })
  const w = new World(data)
  let time = 100000
  for (const id of ['alpha', 'bravo', 'charlie']) w.join(id, id, 0, 1)
  w.tick(time)
  const advance = (ms: number) => {
    for (let i = 0; i < ms; i += 50) w.tick((time += 50))
  }
  return { w, advance, me: (id = 'alpha') => w.view(id).me }
}
test('training points enforce cap, apply to existing heroes, and charge only actual respecs above level 20', () => {
  const { w, me } = party(25)
  const hp = me().maxHp
  const cmd = { type: 'field', op: 'stats', stats: [8, 2, 0, 0, 0] } as const
  assert.ok(validCommand(cmd))
  w.act('alpha', cmd)
  assert.equal(me().maxHp, Math.round(hp * 1.12))
  assert.equal(me().credits, 1500)
  w.act('alpha', { ...cmd, stats: [9, 2, 0, 0, 0] })
  assert.equal(me().maxHp, Math.round(hp * 1.12))
  w.act('alpha', { ...cmd, stats: [0, 0, 0, 10, 0] })
  assert.equal(me().credits, 1000)
  assert.equal(me().maxHp, hp)
  w.act('alpha', { ...cmd, stats: [0, 0, 0, 10, 0] })
  assert.equal(me().credits, 1000)
  assert.equal(validCommand({ ...cmd, stats: [-1, 11, 0, 0, 0] }), false)
})
test('player rescue takes five seconds, requires proximity, and consumes exactly one kit', () => {
  const { w } = party(5, 3)
  const saved = w.save()
  saved.players[1].body.hp = 0
  saved.players[1].body.downUntil = 120000
  const game = new World(saved)
  for (const id of ['alpha', 'bravo', 'charlie']) game.join(id, id, 0, 1)
  game.tick(100000)
  const rescue = { type: 'field', op: 'rescue', id: 'bravo' } as const
  game.act('alpha', rescue)
  game.act('charlie', rescue)
  for (let t = 100050; t <= 104950; t += 50) game.tick(t)
  assert.equal(game.view('bravo').me.hp, 0)
  game.tick(105000)
  assert.equal(game.view('bravo').me.hp, Math.ceil(game.view('bravo').me.maxHp / 4))
  assert.equal([game.view('alpha').me, game.view('charlie').me].filter((x) => x.field?.kits === 0).length, 1)
  assert.ok((game.view('bravo').me.shieldUntil ?? 0) > 105000)
})
test('a return disk is interrupted by movement, consumed only on completion', () => {
  const { w, me, advance } = party(5, 3)
  w.act('alpha', { type: 'field', op: 'return' })
  advance(1200)
  w.act('alpha', { type: 'move', x: 4, z: 1 })
  advance(4100)
  assert.equal(me().zone, 3)
  w.act('alpha', { type: 'field', op: 'return' })
  advance(4000)
  assert.equal(me().zone, 0)
  assert.equal(me().field?.disks, 0)
})
test('private practice has no real rewards or PvP and exits on request', () => {
  const { w, me, advance } = party(50)
  w.act('alpha', { type: 'field', op: 'practice', index: 0 })
  const mob = w.view('alpha').mobs[0]
  assert.ok(mob?.boss)
  assert.equal(w.view('alpha').mobs.length, 1)
  assert.equal(
    w.view('bravo').players.some((b) => b.id === 'alpha'),
    false,
  )
  w.act('alpha', { type: 'attack', id: mob.id })
  advance(13000)
  assert.equal(me().credits, 1500)
  assert.equal(me().kills, 0)
  assert.equal(me().quests?.bosses ?? 0, 0)
  w.act('alpha', { type: 'field', op: 'exit' })
  assert.equal(me().zone, 0)
})
test('whispers are private, block stops messages, reports contain recent evidence', () => {
  const { w, advance } = party()
  const whisper = { type: 'field', op: 'whisper', id: 'bravo', text: '비밀문' } as const
  w.act('alpha', whisper)
  assert.match(w.view('bravo').messages.join(''), /비밀문/)
  assert.doesNotMatch(w.view('charlie').messages.join(''), /비밀문/)
  w.act('bravo', { type: 'field', op: 'block', id: 'alpha' })
  advance(1000)
  w.act('alpha', { ...whisper, text: '무시해' })
  assert.doesNotMatch(w.view('bravo').messages.join(''), /무시해/)
  w.act('bravo', { type: 'field', op: 'report', id: 'alpha', index: 0 })
  assert.equal(w.save().desk?.reports.length, 1)
  assert.ok(w.save().desk?.reports[0].evidence.length)
})

import { danger, moves, pattern } from '../shared/field'
import { trialBoard } from '../shared/trial'
test('each telegraph contains both a damaging spot and a way out', () => {
  const a = { x: 0, z: 0 },
    b = { x: 0, z: 3 }
  for (const [index, [shape]] of moves.entries()) {
    const h = pattern(index, a, b, 0, 500)
    assert.equal(h.shape, shape)
    assert.equal(danger(h, b), true, shape)
    assert.equal(danger(h, shape === 'safe' ? h : { x: 15, z: 15 }), false)
    assert.ok(h.until >= 1850)
  }
})
test('a duel requires mutual consent and cannot inflict regular PvP losses, even for a double KO', () => {
  const { w, advance, me } = party(1)
  w.act('alpha', { type: 'field', op: 'duel', id: 'bravo' })
  assert.equal(w.view('bravo').desk.duel?.active, false)
  w.act('alpha', { type: 'attack', id: 'bravo', pvp: true })
  advance(250)
  assert.equal(me('bravo').hp, me('bravo').maxHp)
  w.act('bravo', { type: 'field', op: 'acceptDuel', id: 'alpha' })
  assert.ok(w.view('alpha').desk.duel?.active)
  for (const [from, to] of [
    ['alpha', 'bravo'],
    ['bravo', 'alpha'],
  ])
    w.act(from, { type: 'attack', id: to, pvp: true })
  advance(20000)
  assert.ok(!w.view('alpha').desk.duel)
  for (const id of ['alpha', 'bravo']) {
    assert.ok(me(id).hp > 0)
    assert.equal(me(id).crime ?? 0, 0)
    assert.equal(me(id).field?.lastLoss, undefined)
  }
})
test('shared trial uses one set of evidence, rejects stale steps and keeps separate verdicts', () => {
  const data = party().w.save()
  for (const p of data.players) {
    p.body.exhibit = true
    p.body.quests = {
      registered: 254,
      field: [],
      underground: [],
      explored: 0,
      inspected: 0,
      side: 0,
      bosses: 0,
      talked: 0,
      decisions: [],
    }
  }
  const w = new World(data)
  const me = (id: string) => w.view(id).me
  for (const id of ['alpha', 'bravo']) w.join(id, id, 0, 1)
  w.act('alpha', { type: 'social', op: 'invite', group: 'party', name: 'bravo' })
  w.act('bravo', { type: 'social', op: 'accept', id: w.view('bravo').social.invites[0].id })
  w.act('bravo', { type: 'field', op: 'groupTrial' })
  assert.equal(me('alpha').trial?.seed, me('bravo').trial?.seed)
  assert.equal(w.view('bravo').desk.trial.length, 2)
  const { strikes, names, drawers } = trialBoard(me('alpha').trial!.seed)
  const choice = [0, 1, 2, 3].find((i) => !strikes.includes(i))!
  const twins = drawers.flatMap((a, i) => (drawers.some((b, j) => a.art === b.art && i !== j) ? [i] : []))
  w.act('alpha', { type: 'trial', rev: 1, op: 'step', choice })
  w.act('bravo', { type: 'trial', rev: 1, op: 'step', choice })
  assert.equal(me('bravo').trial?.rev, 2)
  w.act('bravo', { type: 'trial', rev: 2, op: 'merge', picks: [twins[0], twins[1]] })
  assert.equal(me('alpha').trial?.stage, 'wire')
  w.act('alpha', {
    type: 'trial',
    rev: 3,
    op: 'wire',
    picks: [names.indexOf(drawers[twins[0]].name), names.indexOf(drawers[twins[1]].name)],
  })
  assert.equal(w.view('bravo').desk.trial.length, 0)
  w.act('alpha', { type: 'trial', rev: 4, op: 'verdict', choice: 0 })
  assert.equal(me('alpha').trial?.stage, 'closed')
  assert.equal(me('bravo').trial?.stage, 'verdict')
})

test('practice cooldowns and buffs never leak into the shared world or its save file', () => {
  const { w, me } = party(10)
  const before = structuredClone(me())
  w.act('alpha', { type: 'field', op: 'practice', index: 1 })
  w.act('alpha', { type: 'skill', index: 2, id: '' })
  assert.ok(me().cds[2] > before.cds[2])
  const persisted = w.save().players.find((r) => r.body.id === 'alpha')!.body
  assert.deepEqual(persisted.cds, before.cds)
  assert.equal(persisted.field?.practice, undefined)
  w.act('alpha', { type: 'field', op: 'exit' })
  assert.deepEqual(me().cds, before.cds)
  assert.equal(me().traitAt, before.traitAt)
  assert.equal(me().hp, before.hp)
  assert.equal(me().mp, before.mp)
})
