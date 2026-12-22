import test from 'node:test'
import assert from 'node:assert/strict'
import { npcs } from '../shared/catalog'
import { patrol, villageBlocks, townsfolk } from '../shared/town'
import { approach, distance } from '../shared/physics'
test('three named town services stay in town, the other six residents have regional assignments', () => {
  assert.deepEqual(
    npcs.filter((n) => !n.zone).map((n) => n.name),
    ['하늘소', '피시키드', 'Ospaggi'],
  )
  assert.equal(npcs[2].zone, 5)
  assert.equal(npcs[4].zone, 4)
})
test('town patrols repeat consistently, move continuously and avoid stalls and CRT', () => {
  for (const i of townsfolk.keys()) {
    let last = patrol(i, 0),
      total = 0
    for (let now = 100; now < 120000; now += 100) {
      const here = patrol(i, now)
      assert.deepEqual(here, patrol(i, now))
      const d = distance(here, last)
      assert.ok(d < 0.2)
      total += d
      assert.ok(
        !villageBlocks.some(([x, z, w, h]) => Math.abs(here.x - x) < w && Math.abs(here.z - z) < h),
        townsfolk[i].name,
      )
      assert.ok(here.z >= -6.5 || Math.abs(here.x) > 5.2)
      last = here
    }
    assert.ok(total > 60)
  }
})
test('vendor collision leaves the path to the eastern gate open', () => {
  const pos = { x: 0, z: 4 }
  for (let i = 0; i < 100; i++) approach(pos, { x: 18, z: 4 }, 0.225, 0)
  assert.equal(pos.x, 18)
  const near = { x: 8, z: 1 }
  for (let i = 0; i < 30; i++) approach(near, { x: 8, z: -2 }, 0.225, 0)
  assert.ok(near.z >= -0.361)
})

import { PatrolClock } from '../src/movement'
test('walkers do not freeze or switch to idle when world updates arrive unevenly', () => {
  const clock = new PatrolClock()
  let last = patrol(0, 0),
    max = 0,
    min = 10
  for (let f = 0; f <= 240; f++) {
    const time = (f * 1000) / 60
    const server = Math.floor(f / 6) * 100 - (f >= 30 && f % 30 < 6 ? 100 : 0)
    const p = patrol(0, clock.sample(time, server + 6300))
    if (f > 12) {
      const speed = distance(p, last) * 60
      min = Math.min(min, speed)
      max = Math.max(max, speed)
      assert.ok(p.weight > 0.9)
    }
    last = p
  }
  assert.ok(min > 1.15 && max < 1.35, [min, max].join(' '))
  console.log('walking speed range m/s', min, max)
})
test('patrol heading, gait and velocity stay continuous through corners and reversals', () => {
  for (const i of townsfolk.keys()) {
    let prev = patrol(i, 0)
    for (let ms = 10; ms <= 90000; ms += 10) {
      const p = patrol(i, ms),
        angle = p.angle - prev.angle
      assert.ok(Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < 0.09)
      assert.ok(Math.abs(p.weight - prev.weight) < 0.04)
      assert.ok(Math.abs(Math.sin(p.phase) - Math.sin(prev.phase)) < 0.11)
      prev = p
    }
  }
})
