import test from 'node:test'
import assert from 'node:assert/strict'
import { beastHit, beastLoot, beastStride, resetBeast } from '../server/beasts'
import { beastEntry, beastPath } from '../shared/beasts'
import { population, newPlayer } from '../server/simActors'
import { jobs } from '../shared/catalog'
import { blankGear } from '../shared/gear'
function fixture(zone: number, v: number) {
  const mobs = population().filter((m) => m.zone === zone)
  const m = mobs[v],
    p = newPlayer('reader', '여울', 0, 0)
  Object.assign(p.body, { zone, x: m.body.x, z: m.body.z + 1 })
  m.threat.set('reader', { damage: 1, lastHit: 10000 })
  return { m, p, mobs }
}
test('32 variants share their dungeon behavior and preview routes match the actual spawns', () => {
  const names = new Set<string>(),
    moves = new Set<string>()
  for (let z = 1; z <= 8; z++)
    for (let v = 0; v < 4; v++) {
      const entry = beastEntry(z, v)!
      assert.deepEqual(entry, beastEntry(z + 8, v))
      names.add(entry.name)
      moves.add(entry.move)
      const { m, mobs } = fixture(z, v)
      assert.equal(entry.name, m.body.name)
      assert.deepEqual(
        beastPath(v),
        mobs.filter((q) => q.body.variant === v && !q.body.boss).map((q) => q.home),
      )
    }
  assert.equal(names.size, 32)
  assert.equal(moves.size, 32)
  assert(!beastEntry(17, 0))
  assert(!beastEntry(0, 2))
  assert(!beastEntry(2, 4))
})
test('every variant warns before it triggers, without any direct lethal damage or hard stuns', () => {
  for (let z = 1; z <= 8; z++)
    for (let v = 0; v < 4; v++) {
      const { m, p, mobs } = fixture(z, v)
      const { every, move } = beastEntry(z, v)!
      const hp = p.body.hp
      assert(every >= 2)
      for (let i = 1; i < every; i++) assert.equal(beastHit(m, p, 10000 + i * 1650, mobs), 1)
      assert.equal(m.body.badge, move)
      const factor = beastHit(m, p, 10000 + every * 1650, mobs)
      assert(factor >= 0.8 && factor <= 1.3)
      assert.equal(m.body.badge, undefined)
      assert.equal(p.body.hp, hp)
      assert(!p.body.stunUntil)
      resetBeast(m)
      assert.equal(beastHit(m, p, 20000, mobs), 1)
    }
})
test('sidestepping a marked blast or guarding a shove cancels the special effect', () => {
  const { m, p, mobs } = fixture(7, 0)
  const n = beastEntry(7, 0)!.every
  for (let i = 1; i < n; i++) beastHit(m, p, 1000 * i, mobs)
  p.body.x += 2
  assert.equal(beastHit(m, p, 1000 * n, mobs), 1)
  assert(m.slowUntil >= 1000 * n)
  const { m: a, p: b, mobs: c } = fixture(2, 2)
  b.body.guardUntil = 100000
  const z = b.body.z
  for (let i = 1; i <= beastEntry(2, 2)!.every; i++) beastHit(a, b, 1000 * i, c)
  assert.equal(b.body.z, z)
})
test('switching between skills and regular hits bypasses the librarian shield', () => {
  const { m, p, mobs } = fixture(5, 1)
  assert.equal(beastHit(p, m, 1000, mobs), 1)
  assert.equal(beastHit(p, m, 2000, mobs), 1)
  assert(beastHit(p, m, 3000, mobs) < 1)
  assert.equal(beastHit(p, m, 4000, mobs, jobs[0].skills[0]), 1)
})
test('idle, boss, offline, dead, cross-zone, PvP and siege combat never gain extra effects', () => {
  const { m, p, mobs } = fixture(3, 0)
  const check = () => {
    for (let i = 0; i < 6; i++) assert.equal(beastHit(m, p, 1000 + i * 1200, mobs), 1)
    assert.equal(beastStride(m, p, 15000), 1)
    assert.equal(m.body.badge, undefined)
  }
  m.threat.clear()
  check()
  m.threat.set('reader', { damage: 1, lastHit: 1000 })
  p.online = false
  check()
  p.online = true
  p.body.hp = 0
  check()
  p.body.hp = 100
  p.body.zone = 4
  check()
  p.body.zone = 3
  m.body.boss = true
  check()
  m.body.boss = false
  p.body.zone = m.zone = 17
  check()
  assert.equal(beastHit(p, p, 2000, mobs), 1)
})
test('specialized gear materials honor bag limits, lucky drops, and the seasonal record cap', () => {
  const { m, p } = fixture(1, 1)
  beastLoot(p, m, () => 0.26)
  assert.equal(!!p.body.gear, false)
  beastLoot(p, m, () => 0.24)
  assert.equal(p.body.gear?.stock[1], 1)
  const full = blankGear()
  full.stock[0] = 99 * 32
  p.body.gear = full
  beastLoot(p, m, () => 0)
  assert.equal(p.body.gear.stock[1], 0)
  m.body.boss = true
  p.body.gear = blankGear()
  beastLoot(p, m, () => 0)
  assert.equal(p.body.gear.stock[1], 0)
})
