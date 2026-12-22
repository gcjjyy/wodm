import assert from 'node:assert/strict'
import test from 'node:test'
import { validForge } from '../shared/forge'
import { forgeAct } from '../server/forge'
import { newPlayer, weaponPower } from '../server/simActors'

function smith(plus: number) {
  const p = newPlayer('smith', '야간장인', 0, 0)
  Object.assign(p.body, { plus, ore: 10, credits: 7500 })
  return p
}

test('only integer risk levels +4 to +8 and a plain repair command are accepted', () => {
  for (const step of [4, 5, 6, 7, 8]) assert.ok(validForge({ type: 'forge', step }))
  assert.ok(validForge({ type: 'repair' }))
  for (const cmd of [
    null,
    [],
    {},
    'forge',
    { type: 'buy' },
    { type: 'forge' },
    { type: 'forge', step: '4' },
    { type: 'forge', step: 3 },
    { type: 'forge', step: 4.1 },
    { type: 'forge', step: 9 },
    { type: 'forge', step: NaN },
    { type: 'forge', step: 6, roll: 0 },
    { type: 'repair', step: 4 },
  ]) {
    assert.equal(validForge(cmd), false)
  }
})

for (const { step, cost, counts } of [
  { step: 4, cost: 450, counts: [70, 30, 0, 0, 0] },
  { step: 5, cost: 900, counts: [50, 0, 40, 10, 0] },
  { step: 6, cost: 1800, counts: [35, 0, 45, 20, 0] },
  { step: 7, cost: 3600, counts: [20, 0, 50, 0, 30] },
  { step: 8, cost: 7200, counts: [10, 0, 50, 0, 40] },
]) {
  test(
    '+' + step + ' applies all 100 percentile outcomes and consumes the listed costs even on failure',
    () => {
      const actual = [0, 0, 0, 0, 0]
      for (let percentile = 0; percentile < 100; percentile++) {
        const p = smith(step - 1)
        forgeAct(p, { type: 'forge', step }, percentile / 100)
        const b = p.body
        assert.equal(b.ore, 10 - step)
        assert.equal(b.forgeRevision, 1)
        assert.equal(b.credits, 7500 - cost)
        assert.equal(p.messages.length, 1)
        if (b.broken) {
          assert.equal(b.plus, step - 1)
          actual[3]++
        } else if (b.plus === step) actual[0]++
        else if (b.plus === step - 1) actual[1]++
        else if (b.plus === step - 2) actual[2]++
        else if (b.plus === 0) actual[4]++
        else assert.fail('invalid level')
      }
      assert.deepEqual(actual, counts)
    },
  )
}
test('cracked weapon cannot be forged and only a paid town repair restores it to +4', () => {
  const p = smith(5)
  forgeAct(p, { type: 'forge', step: 6 }, 0.8)
  assert.equal(p.body.broken, true)
  assert.equal(weaponPower(p.body), weaponPower(smith(0).body))
  const cracked = { ...p.body }
  forgeAct(p, { type: 'forge', step: 6, rev: 1 }, 0.0)
  assert.deepEqual(p.body, cracked)
  for (const changes of [{ zone: 1 }, { ore: 1 }, { credits: 599 }]) {
    Object.assign(p.body, cracked, changes)
    const before = { ...p.body }
    forgeAct(p, { type: 'repair', rev: 1 })
    assert.deepEqual(p.body, before)
  }
  Object.assign(p.body, cracked)
  forgeAct(p, { type: 'repair', rev: 1 })
  assert.equal(p.body.plus, 4)
  assert.ok(!p.body.broken)
  assert.equal(weaponPower(p.body), weaponPower(smith(4).body))
  assert.ok(weaponPower(p.body) > weaponPower(smith(0).body))
  assert.equal(p.body.ore, 2)
  assert.equal(p.body.credits, 5100)
  assert.equal(p.body.forgeRevision, 2)
  const fixed = { ...p.body }
  forgeAct(p, { type: 'repair', rev: 1 })
  assert.deepEqual(p.body, fixed)
})
test('unaffordable, out-of-town, skip, offline, stale and over-cap attempts cannot alter inventory', () => {
  for (const change of [
    { credits: 449 },
    { ore: 3 },
    { hp: 0 },
    { zone: 14 },
    { plus: 2 },
    { plus: 4 },
    { plus: 8 },
  ]) {
    const p = smith(3)
    Object.assign(p.body, change)
    const before = { ...p.body }
    forgeAct(p, { type: 'forge', step: 4 }, 0)
    assert.deepEqual(p.body, before)
  }
  const p = smith(3)
  p.online = false
  forgeAct(p, { type: 'forge', step: 4 }, 0)
  assert.deepEqual(p.body, smith(3).body)
  p.online = true
  forgeAct(p, { type: 'forge', step: 4 }, 0.69999)
  assert.equal(p.body.plus, 4)
  const before = { ...p.body }
  forgeAct(p, { type: 'forge', step: 4 }, 0)
  assert.deepEqual(p.body, before)
})

test('revision must be a nonnegative safe integer on forging and repairs', () => {
  for (const c of [{ type: 'repair' }, { type: 'forge', step: 4 }]) {
    for (const rev of [0, 1, 97, Number.MAX_SAFE_INTEGER]) assert.ok(validForge({ ...c, rev }))
    for (const rev of [-1, 0.2, null, '0', NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
      assert.equal(validForge({ ...c, rev }), false)
  }
})
test('a repeated +4 after maintain consumes no second fee even if the retry would win', () => {
  const p = smith(3)
  const command = { type: 'forge', step: 4, rev: 0 } as const
  forgeAct(p, command, 0.79)
  assert.equal(p.body.plus, 3)
  assert.equal(p.body.ore, 6)
  assert.equal(p.body.forgeRevision, 1)
  const previous = { ...p.body }
  forgeAct(p, command, 0.2)
  forgeAct(p, { type: 'forge', step: 4 }, 0.2)
  forgeAct(p, { ...command, rev: 2 }, 0.2)
  assert.deepEqual(p.body, previous)
  forgeAct(p, { ...command, rev: 1 }, 0.2)
  assert.equal(p.body.plus, 4)
  assert.equal(p.body.ore, 2)
  assert.equal(p.body.credits, 6600)
  assert.equal(p.body.forgeRevision, 2)
})
