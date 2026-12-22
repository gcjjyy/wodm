import assert from 'node:assert/strict'
import test from 'node:test'
import { bootBonus, validBoot, memory } from '../shared/boot.js'
import { bootAct } from '../server/boot.js'
import { newPlayer } from '../server/simActors.js'
const pack = { type: 'boot', slot: 2, mask: 9 } as const
test('tool masks must fit exactly within 384KB and one of three profiles', () => {
  assert.equal(memory(9), 384)
  assert(validBoot(pack))
  assert(validBoot({ ...pack, mask: 0 }))
  assert(!validBoot({ ...pack, mask: 73 }))
  for (const mask of [1.1, 99999999999999, 128, -1, '1', NaN, Infinity, null, undefined]) {
    assert(!validBoot({ ...pack, mask }))
  }
  for (const slot of [3, -1, 0.2, {}, '0']) assert(!validBoot({ ...pack, slot }))
  assert(!validBoot(null))
  assert(!validBoot({ type: 'other', slot: 0, mask: 3 }))
})
test('level, location and death gates cannot be bypassed. Saving a profile preserves the other two', () => {
  const p = newPlayer('p', '청동', 0, 0)
  p.body.level = 9
  bootAct(p, pack)
  assert(!p.body.boot)
  p.body.level = 10
  p.body.zone = 1
  bootAct(p, pack)
  assert(!p.body.boot)
  p.body.zone = 0
  p.body.hp = 0
  bootAct(p, pack)
  assert(!p.body.boot)
  p.body.hp = 1
  bootAct(p, pack)
  assert.deepEqual(p.body.boot, { slot: 2, presets: [0, 0, 9] })
  assert.deepEqual(bootBonus(p.body), { armor: 0, speed: 0.55, power: 0, heal: 0, mana: 0, xp: 0, gold: 0.25 })
  bootAct(p, { type: 'boot', slot: 1, mask: 114 })
  assert.deepEqual(p.body.boot, { slot: 1, presets: [0, 114, 9] })
  assert.deepEqual(bootBonus(p.body), { speed: 0, armor: 12, power: 0, xp: 0.15, heal: 0.2, mana: 1, gold: 0 })
  bootAct(p, { type: 'boot', slot: 0, mask: 4 })
  assert.equal(bootBonus(p.body).power, 8)
  bootAct(p, { type: 'boot', slot: 0, mask: 127 })
  assert.equal(bootBonus(p.body).power, 8)
})
