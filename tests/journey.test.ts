import { validCommand } from '../server/accounts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../server/world'
import { gainXp, newPlayer, population } from '../server/simActors'
import { gearSkill } from '../shared/gear'
import { jobs } from '../shared/catalog'
import { bonusDraw, contribute } from '../server/contribution'

function seed(job = 2, level = 10) {
  const w = new World()
  w.tick(100000)
  for (const id of ['alpha', 'bravo']) w.join(id, id, 0, job)
  const data = w.save()
  for (const { body: b } of data.players) {
    while (b.level < level) gainXp(b, b.nextXp)
    Object.assign(b, { x: 0, z: 10, credits: 200 })
  }
  return data
}
function start(data: ReturnType<typeof seed>) {
  const w = new World(data)
  for (const { body: b } of data.players) w.join(b.id, b.name, b.race, b.job)
  w.tick(100000)
  return w
}
test('only previously unlocked techniques survive a progression upgrade', () => {
  const data = seed(2, 8)
  const required = (w: World) => gearSkill(w.view('alpha').me, jobs[2].skills[5]).level
  assert.equal(required(start(structuredClone(data))), 40)
  delete data.progression
  const w = start(data)
  assert.equal(required(w), 8)
  assert.equal(required(start(w.save())), 8)
})
test('travel buttons, signposts and retired express commands cannot warp across the surface', () => {
  const data = seed()
  Object.assign(data.players[0].body, { x: 18, z: 4, zone: 0, field: { visited: 65535 } })
  const w = start(data)
  for (const zone of [1, 3, 9, 16, 17, 18]) {
    w.act('alpha', { type: 'travel', zone })
    w.act('alpha', { type: 'field', op: 'road', zone })
    assert.equal(w.view('alpha').me.zone, 0)
  }
  assert.equal(validCommand({ type: 'field', op: 'express', zone: 1 }), false)
  assert.equal(w.view('alpha').me.credits, 200)
})
test('dungeon stairs require a nearby player and return to the same surface region', () => {
  const data = seed()
  Object.assign(data.players[0].body, { zone: 1, x: 0, z: 0 })
  const w = start(data),
    me = () => w.view('alpha').me
  const stairs = { type: 'field', op: 'road', zone: 9 } as const
  w.act('alpha', stairs)
  assert.equal(me().zone, 1)
  w.act('alpha', { type: 'move', x: 0, z: -18 })
  for (let i = 1; i <= 50; i++) w.tick(100000 + i * 50)
  w.act('alpha', stairs)
  assert.equal(me().zone, 9)
  w.act('alpha', { type: 'travel', zone: 0 })
  assert.equal(me().zone, 9)
  w.act('alpha', { ...stairs, zone: 1 })
  assert.equal(me().zone, 9)
  w.act('alpha', { type: 'move', x: 0, z: -18 })
  for (let i = 51; i <= 60; i++) w.tick(100000 + i * 50)
  w.act('alpha', { ...stairs, zone: 1 })
  assert.equal(me().zone, 1)
})
test('ground spell rejects remote coordinates and trains on a hit', () => {
  const data = seed()
  const b = data.players[0].body
  b.zone = 1
  b.field = { practiceHits: 4 }
  const w = start(data)
  const mp = w.view('alpha').me.mp
  const cast = { type: 'ground', index: 1, x: 0, z: 6 } as const
  w.act('alpha', { ...cast, z: -18 })
  w.tick(100050)
  assert.equal(w.view('alpha').me.mp, mp)
  w.act('alpha', cast)
  w.tick(100100)
  assert.ok(w.view('alpha').me.mp < mp)
  assert.equal(w.view('alpha').me.field?.practiceHits, 5)
  const saved = w.save()
  saved.players[0].body.zone = 0
  const hall = start(saved)
  for (let i = 0; i < 2; i++) hall.act('alpha', { type: 'field', op: 'graduate' })
  assert.equal(hall.view('alpha').me.field?.rank, 1)
})
test('ally skill heals only a party member', () => {
  const data = seed(3)
  data.players[1].body.hp = 40
  const w = start(data)
  const cmd = { type: 'skill', index: 1, id: 'bravo' } as const
  const hp = w.view('bravo').me.hp
  w.act('alpha', cmd)
  assert.equal(w.view('bravo').me.hp, hp)
  w.act('alpha', { type: 'social', op: 'invite', group: 'party', name: 'bravo' })
  w.act('bravo', { type: 'social', op: 'accept', id: w.view('bravo').social.invites[0].id })
  w.act('alpha', cmd)
  assert.ok(w.view('bravo').me.hp > hp)
})
test('a support player qualifies for exactly one bonus draw per boss', () => {
  const boss = population().find((m) => m.zone === 3 && m.body.boss)!
  const p = newPlayer('a', 'alpha', 0, 3)
  p.online = true
  Object.assign(p.body, { zone: 3, x: boss.body.x, z: boss.body.z })
  contribute(boss, p, 1, 100, 100000)
  assert.equal(bonusDraw(boss, 121000), p)
  assert.equal(bonusDraw(boss, 121000), undefined)
  assert.equal(p.body.gear?.shards[2], 2)
})
test('quest dialogue must be in reach and field players cannot detour through instances to warp home', () => {
  const data = seed()
  Object.assign(data.players[0].body, { zone: 1, x: 100, z: 0, level: 40 })
  const w = start(data)
  w.act('alpha', { type: 'talk', index: 5 })
  assert.equal((w.view('alpha').me.quests?.talked ?? 0) & 32, 0)
  for (const zone of [0, 2, 9, 17, 18]) w.act('alpha', { type: 'travel', zone })
  assert.equal(w.view('alpha').me.zone, 1)
  assert.equal(w.view('alpha').me.x, 100)
})
