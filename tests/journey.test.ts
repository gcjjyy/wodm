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
test('road requires proximity, rewards once and enables express transit', () => {
  const data = seed()
  const road = { type: 'field', op: 'road', zone: 1 } as const
  const express = { ...road, op: 'express' } as const
  const setup = start(data)
  setup.act('alpha', road)
  setup.act('alpha', express)
  assert.equal(setup.view('alpha').me.zone, 0)
  function cross(snapshot: typeof data) {
    Object.assign(snapshot.players[0].body, { x: 18, z: 4, zone: 0 })
    const w = start(snapshot)
    w.act('alpha', road)
    assert.equal(w.view('alpha').me.zone, 1)
    assert.equal(w.view('alpha').me.credits, 230)
    return w.save()
  }
  const result = cross(cross(setup.save()))
  result.players[0].body.zone = 0
  const w = start(result)
  w.act('alpha', express)
  assert.equal(w.view('alpha').me.credits, 170)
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
