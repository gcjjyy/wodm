import test from 'node:test'
import assert from 'node:assert/strict'
import { races, jobs } from '../shared/catalog.js'
test('every character combination has a viable active opening and progression', () => {
  assert.equal(races.length, 8)
  assert.equal(jobs.length, 10)
  const learned = new Set<string>()
  for (const j of jobs) {
    assert.deepEqual(
      j.skills.map((s) => s.level),
      [1, 1, 2, 10, 22, 40],
    )
    for (const s of j.skills) {
      assert.ok(!learned.has(s.name))
      learned.add(s.name)
      assert.ok(s.cd > 0 && s.mp > 0 && s.level <= 40)
    }
    for (const r of races) {
      assert.ok(
        j.skills.some(
          (s) =>
            s.level === 1 &&
            s.mp <= j.mp + r.mp &&
            s.power > 0 &&
            ['hit', 'aoe', 'drain', 'stun'].includes(s.kind),
        ),
      )
      assert.ok(j.hp + r.hp > 0)
    }
  }
})
import { classChoices, trained } from '../shared/catalog.js'
test('every ancestry has an individual class set and every profession is represented', () => {
  assert.equal(new Set(classChoices.map((a) => a.join(','))).size, 8)
  assert.equal(new Set(classChoices.flat()).size, 10)
  for (const a of classChoices) assert.ok(a.length >= 4 && a.length < 10)
  assert.ok(!trained(1, 5) && trained(1, 1) && trained(6, 2) && trained(7, 9))
})
