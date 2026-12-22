import test from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../server/world'
import { validCommand } from '../server/accounts'
import { routeTo } from '../shared/path'
import { relays, fileName } from '../shared/relays'
import { borders } from '../shared/continent'
import { roads } from '../shared/journey'
import { distance } from '../shared/physics'
const now = 100000
function seed() {
  const w = new World()
  w.tick(now)
  w.join('a', '탐사자', 0, 0)
  return w.save()
}
function load(s: ReturnType<typeof seed>, zone: number) {
  const { x, z } = relays[zone - 1]
  Object.assign(s.players[0].body, { x, z, zone })
  const w = new World(s)
  w.join('a', '탐사자', 0, 0)
  return w
}
test('every outdoor relay is walkable from every border and clear of road triggers', () => {
  for (const r of relays) {
    for (const edge of borders[r.zone]) assert.ok(routeTo(r.zone, edge, { x: r.x, z: r.z + 1.6 }).length)
    for (const road of roads(r.zone, 0, now)) assert.ok(distance(r, road) > 5.5)
  }
})
test('each letter and the final file pay once in any order across restarts', () => {
  let s = seed()
  const initial = s.players[0].body.credits
  for (const zone of [2, 8, 5, 3, 4, 1, 7, 6]) {
    const w = load(s, zone)
    for (let i = 0; i < 2; i++) w.act('a', { type: 'field', op: 'decode', zone })
    s = w.save()
  }
  const w = load(s, 6)
  w.act('a', { type: 'field', op: 'decode', zone: 6 })
  assert.equal(fileName(w.view('a').me), 'AUTOEXEC.BAT')
  assert.equal(w.view('a').me.credits, initial + 900)
})
test('invalid, distant and cross-zone relay requests cannot award credits', () => {
  for (const zone of [0, -1, 1.5, 9, '1'])
    assert.equal(validCommand({ type: 'field', op: 'decode', zone }), false)
  const w = load(seed(), 1)
  w.act('a', { type: 'field', op: 'decode', zone: 2 })
  const s = w.save()
  s.players[0].body.x = 0
  const other = new World(s)
  other.join('a', '탐사자', 0, 0)
  other.act('a', { type: 'field', op: 'decode', zone: 1 })
  assert.equal(fileName(other.view('a').me), '________.BAT')
})
test('rest checks combat and cargo and shares one cooldown across relays and restarts', () => {
  const rest = (w: World, zone = 1) => w.act('a', { type: 'field', op: 'rest', zone })
  for (const key of ['pvpUntil', 'combatUntil', 'detainedUntil', 'carrying']) {
    const s = seed(),
      p = s.players[0]
    p.body.mp = 0
    if (key === 'carrying') p.body.carrying = true
    else Object.assign(p, { [key]: now + 5000 })
    const w = load(s, 1)
    rest(w)
    assert.equal(w.view('a').me.mp, 0, key)
  }
  const s = seed()
  s.players[0].body.hp = 1
  s.players[0].body.mp = 0
  const w = load(s, 1)
  rest(w)
  const b = w.view('a').me
  assert.equal(b.hp, b.maxHp)
  assert.equal(b.mp, b.maxMp)
  assert.equal(b.field?.restedUntil, now + 60000)
  const next = w.save()
  next.players[0].body.mp = 0
  const other = load(next, 2)
  rest(other, 2)
  assert.equal(other.view('a').me.mp, 0)
})
