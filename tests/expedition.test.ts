import test from 'node:test'
import assert from 'node:assert/strict'
import { areas, validQuest } from '../shared/expedition.js'

test('field, dungeon and boss entries map one-to-one with the eight level bands', () => {
  assert.deepEqual(
    areas.map((a) => a.level),
    [1, 4, 7, 13, 21, 28, 35, 42],
  )
  const names = new Set(areas.flatMap((a) => [a.name, a.dungeon, ...a.mobs, a.boss]))
  assert.equal(names.size, 56)
})
test('the quest parser rejects invalid region numbers, NPC answers and unrelated inputs', () => {
  for (const cmd of [
    null,
    undefined,
    {},
    { type: 'quest', op: 'register', index: 8 },
    { type: 'quest', op: 'register', index: 0 },
    { type: 'quest', op: 'inspect', index: 1, choice: 3 },
    { type: 'quest', op: 'choice', index: 10, choice: 1 },
    { type: 'quest', op: 'choice', index: 8, choice: 2 },
    { type: 'quest', op: 'register', index: '1' },
  ])
    assert(!validQuest(cmd))
  assert(validQuest({ type: 'quest', op: 'register', index: 7 }))
  assert(validQuest({ type: 'quest', op: 'choice', index: 8, choice: 1 }))
})

import { questAct, questKill, questTalk, questVisit } from '../server/expedition.js'
import { newPlayer, type Mob, type Player } from '../server/simActors.js'
import { progress, hasExhibit, namedReady } from '../shared/expedition.js'
import { npcs } from '../shared/catalog.js'

function kill(p: Player, zone: number, boss = false) {
  const m = { zone, body: { boss, hp: 0 } } as Mob
  p.body.zone = zone
  questKill(p, m)
}
const start = () => newPlayer('id', '관람객', 0, 0)
test('existing garden kills and display are imported without duplicate rewards', () => {
  const p = start()
  p.body.kills = 3
  p.body.exhibit = true
  const credits = p.body.credits
  const ore = p.body.ore
  kill(p, 1)
  assert(progress(p.body, 0).displayed)
  assert.equal(progress(p.body, 0).field, 3)
  assert.equal(p.body.credits, credits)
  assert.equal(p.body.ore, ore)
})

test('inspection requires an expedition and the matching puzzle. Registration pays once at headquarters', () => {
  const p = start()
  const register = () => questAct(p, { type: 'quest', op: 'register', index: 1 })
  const solve = (choice: number) => questAct(p, { type: 'quest', op: 'inspect', index: 1, choice })
  register()
  assert(!hasExhibit(p.body, 1))
  kill(p, 2)
  kill(p, 2)
  solve(1)
  assert(!progress(p.body, 1).solved)
  p.body.zone = 10
  questVisit(p)
  solve(2)
  assert(!progress(p.body, 1).solved)
  solve(1)
  assert(progress(p.body, 1).solved)
  register()
  assert(!hasExhibit(p.body, 1))
  p.body.zone = 0
  const credits = p.body.credits
  register()
  assert(hasExhibit(p.body, 1))
  assert(p.body.credits > credits)
  const again = JSON.stringify(p.body)
  register()
  assert.equal(JSON.stringify(p.body), again)
})

test('boss victory, dungeon fieldwork and rewards remain independent and one-time', () => {
  const p = start()
  const claim = () => questAct(p, { type: 'quest', op: 'side', index: 0 })
  p.body.kills = 3
  p.body.zone = 9
  questVisit(p)
  const startFunds = p.body.credits
  kill(p, 9, true)
  assert(progress(p.body, 0).boss)
  assert(p.body.credits > startFunds)
  const funds = p.body.credits
  kill(p, 9, true)
  claim()
  assert.equal(funds, p.body.credits)
  questAct(p, { type: 'quest', op: 'inspect', index: 0, choice: 2 })
  claim()
  assert(progress(p.body, 0).side)
  const after = p.body.credits
  claim()
  assert.equal(after, p.body.credits)
  assert(!progress(p.body, 1).side)
  assert(!hasExhibit(p.body, 0))
})

test('the last exhibit requires all seven prior exhibits without forcing a boss kill', () => {
  const p = start()
  for (let i = 0; i < 4; i++) kill(p, 8)
  p.body.zone = 16
  questVisit(p)
  const solve = () => questAct(p, { type: 'quest', op: 'inspect', index: 7, choice: 0 })
  const register = () => questAct(p, { type: 'quest', op: 'register', index: 7 })
  solve()
  p.body.zone = 0
  register()
  assert(!hasExhibit(p.body, 7))
  p.body.quests!.registered = 0b1111110
  p.body.exhibit = true
  p.body.zone = 16
  solve()
  p.body.zone = 0
  register()
  assert(hasExhibit(p.body, 7))
})

test('named resolutions require contact plus individual milestones and never let repeated commands alter a choice', () => {
  const p = start()
  const decide = (choice: number) => questAct(p, { type: 'quest', op: 'choice', index: 0, choice })
  questTalk(p, 8)
  assert(!p.body.quests?.talked)
  questTalk(p, 0)
  assert(!namedReady(p.body, 0))
  decide(0)
  assert(!p.body.quests!.decisions[0])
  p.body.exhibit = true
  assert(namedReady(p.body, 0))
  decide(0)
  const saved = JSON.stringify(p.body)
  assert.equal(p.body.quests!.decisions[0], 1)
  decide(1)
  decide(0)
  assert.equal(JSON.stringify(p.body), saved)
  for (let i = 1; i <= 8; i++) {
    p.body.zone = npcs[i].zone
    questTalk(p, i)
    assert(p.body.quests!.talked & (1 << i))
  }
})

test('all 32 journal entries and nine episodes can be finished without corrupting earlier saved chapters', () => {
  const p = start(),
    b = p.body
  b.level = 45
  b.plus = 1
  b.kills = 3
  b.exhibit = true
  const solutions = [2, 1, 0, 2, 1, 0, 2, 0]
  for (let i = 0; i < 8; i++) {
    for (let n = 0; n < 4; n++) kill(p, 1 + i)
    b.zone = 9 + i
    questVisit(p)
    for (let n = 0; n < 5; n++) kill(p, 9 + i)
    const before = b.quests!
    const copy = structuredClone(before)
    questAct(p, { type: 'quest', op: 'inspect', index: i, choice: solutions[i] })
    assert.deepEqual(before, copy)
    questAct(p, { type: 'quest', op: 'side', index: i })
    kill(p, 9 + i, true)
    b.zone = 0
    if (i) questAct(p, { type: 'quest', op: 'register', index: i })
    const s = progress(b, i)
    assert(s.fieldDone && s.side && s.boss && s.displayed, areas[i].name)
  }
  const beforePotions = b.potions
  for (let i = 0; i < 9; i++) {
    b.zone = npcs[i].zone
    questTalk(p, i)
    assert(namedReady(b, i), npcs[i].name)
    questAct(p, { type: 'quest', op: 'choice', index: i, choice: i % 2 })
    assert(!namedReady(b, i))
  }
  assert.equal(b.potions, beforePotions + 27)
  assert.deepEqual(b.quests!.decisions, [1, 2, 1, 2, 1, 2, 1, 2, 1])
})
