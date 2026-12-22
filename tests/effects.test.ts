import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Box3, Group } from 'three'
import { makeEffects } from '../src/effects'
import type { Entity } from '../shared/protocol'
const me: Entity = { id: '1', name: 'test', hp: 1, maxHp: 1, level: 1, angle: 0, x: 0, z: 0, job: 1 }
const foe: Entity = { ...me, id: '2', x: 10, z: 2 }
test('projectile travels to target, short-lived effects clear without touching terrain', () => {
  const scene = new Scene(),
    terrain = new Group()
  scene.add(terrain)
  const fx = makeEffects(scene)
  fx.trigger(me, foe)
  fx.update(0.02)
  const x = new Box3().setFromObject(scene, true).min.x
  fx.update(0.24)
  assert(new Box3().setFromObject(scene, true).min.x > x + 1)
  fx.update(1)
  assert(new Box3().setFromObject(scene, true).isEmpty())
  fx.dispose()
  assert.deepEqual(scene.children, [terrain])
})
test('all skill types have finite, visible, bounded geometry, including self and zero-distance casts', () => {
  const scene = new Scene(),
    fx = makeEffects(scene)
  for (const kind of ['hit', 'aoe', 'heal', 'guard', 'drain', 'stun', 'haste', 'slow', 'blink'] as const) {
    fx.trigger({ ...me, job: 0 }, ['heal', 'guard', 'haste'].includes(kind) ? undefined : me, kind)
    fx.update(0.08)
    const box = new Box3().setFromObject(scene, true)
    assert(!box.isEmpty() && Number.isFinite(box.max.y) && box.min.y >= -0.5)
    fx.update(2)
    assert(new Box3().setFromObject(scene, true).isEmpty())
  }
  fx.dispose()
})
