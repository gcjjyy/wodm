import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validCommand } from '../server/accounts'
import { campAction, campKill } from '../server/camp'
import { campDay, nightWatch, campSite, campState } from '../shared/camp'
import { routeTo } from '../shared/path'
import { distance, approach } from '../shared/physics'
import { blankGear, compareGear, catalogue } from '../shared/gear'
import { newPlayer } from '../server/simActors'
function hero() {
  const p = newPlayer('alpha', 'alpha', 0, 1)
  p.online = true
  Object.assign(p.body, { zone: 1, credits: 300, ...campSite })
  return p
}
test('route follows shared movement around buildings and PvP pillars', () => {
  for (const [z, x, y, u, v] of [
    [0, -20, -10, 20, -10],
    [0, 8, 10, 8, -10],
    [3, 9, 1, 9, -9],
    [0, 15, 16, 15, 4],
  ]) {
    const from = { x, z: y },
      to = { x: u, z: v }
    const path = routeTo(z, from, to)
    assert.ok(path.length > 1)
    for (const point of path) {
      for (let i = 0; i < 250 && distance(from, point) > 0.01; i++) approach(from, point, 0.21, z)
      assert.ok(distance(from, point) < 0.01)
    }
    assert.ok(distance(from, to) < 0.01)
  }
  for (const [z, x, y] of [
    [0, 0, -10],
    [0, -8, -2],
    [3, 9, -3],
    [17, 0, 1],
  ])
    assert.deepEqual(routeTo(z, { x: 2, z: 3 }, { x, z: y }), [])
})
test('Korean day resets at 05 and shifts change at 06 and 18', () => {
  const t = Date.parse('2026-12-22T05:00:00+09:00')
  assert.ok(campDay(t) > campDay(t - 1))
  assert.ok(nightWatch(t))
  assert.equal(nightWatch(t + 3600000), false)
  assert.ok(nightWatch(t + 13 * 3600000))
})
test('camp rejects remote, stale and repeated claims and orders', () => {
  const p = hero(),
    t = 100000,
    b = p.body,
    initial = b.potions
  assert.ok(validCommand({ type: 'field', op: 'enlist', zone: 1 }))
  assert.ok(!validCommand({ type: 'field', op: 'supply', zone: 9, shift: 1 }))
  campAction(p, t, 'supply', 1, 1)
  assert.equal(b.credits, 300)
  for (let j = 0; j < 2; j++) campAction(p, t, 'supply', 1, 0)
  assert.equal(b.potions, initial + 3)
  campAction(p, t, 'enlist', 1)
  campKill(p, 2, t)
  assert.equal(campState(b, t).hits[0], 0)
  for (let j = 0; j < 5; j++) campKill(p, 1, t)
  b.x = 0
  campAction(p, t, 'collect', 1)
  assert.equal(b.credits, 270)
  b.x = 7
  for (let j = 0; j < 2; j++) campAction(p, t, 'collect', 1)
  assert.equal(b.credits, 390)
  assert.equal(b.gear?.fragments?.[0], 1)
  assert.equal(campState(b, t + 86400000).hits[0], -1)
})
test('comparison handles both ring slots without changing equipment', () => {
  const b = hero().body
  const ring = {
    spec: catalogue.findIndex((d) => d.slot === 7),
    plus: 0,
    durability: 100,
    maker: '',
    option: 0,
    id: 1,
    slot: 7,
  }
  b.gear = { ...blankGear(), items: [ring] }
  const candidate = { ...ring, id: 2 }
  const a = compareGear(b, candidate, 7),
    c = compareGear(b, candidate, 8)
  assert.equal(a.old, ring)
  assert.equal(c.old, undefined)
  assert.equal(a.power, 0)
  assert.equal(b.gear.items.length, 1)
})
import { advanceDuty, buyAtBooth } from '../server/camp'
import { duties, campPay, booth, bazaar } from '../shared/camp'
test('each field requires the right actions at the right stops before one payout', () => {
  const p = hero(),
    b = p.body,
    t = 100000
  for (const [i, list] of duties.entries()) {
    const zone = i + 1
    Object.assign(b, { zone, ...campSite })
    const credits = b.credits
    campAction(p, t, 'enlist', zone)
    for (const [step, stage] of list.entries()) {
      if (stage.kind === 'visit') {
        campKill(p, zone, t)
        Object.assign(b, { x: 0, z: 20 })
        advanceDuty(p, zone, t, 'visit', step)
        Object.assign(b, { x: stage.x, z: stage.z })
        advanceDuty(p, zone, t, 'visit', step + 1)
      } else advanceDuty(p, zone, t, 'visit', step)
      assert.equal(campState(b, t).hits[i], step)
      advanceDuty(p, zone, t, stage.kind, step)
      assert.equal(campState(b, t).hits[i], step + 1)
    }
    Object.assign(b, campSite)
    campAction(p, t, 'collect', zone)
    campAction(p, t, 'collect', zone)
    assert.equal(b.credits, credits + campPay(zone))
  }
})
test('timed shop checks opening, proximity, stale quotes and one order per window', () => {
  const p = hero(),
    b = p.body,
    ore = b.ore,
    potions = b.potions
  const at = (h: number) => Date.UTC(2026, 11, 22, h - 9)
  b.zone = 0
  buyAtBooth(p, at(6), 1)
  assert.equal(b.ore, ore)
  Object.assign(b, booth)
  for (const h of [0, 5, 12, 17]) assert.equal(bazaar(at(h)).slot, 0)
  for (const h of [6, 11, 12, 18, 23]) {
    buyAtBooth(p, at(h), 1)
    buyAtBooth(p, at(h), 2)
  }
  assert.equal(b.ore, ore + 3)
  assert.equal(b.potions, potions + 5)
  assert.equal(b.credits, 219)
  buyAtBooth(p, at(30), 1)
  assert.equal(b.ore, ore + 6)
})
