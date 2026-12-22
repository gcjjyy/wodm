import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LocalMotion, worldDirection } from '../src/movement'
import { World } from '../server/world'
import { validCommand } from '../server/accounts'
function start() {
  const w = new World()
  w.tick(50000)
  w.join('p', '시험', 0, 0)
  return w
}
test('first rendered frame, delayed snapshots and release before server acknowledgement', () => {
  const w = start(),
    local = new LocalMotion()
  const v = w.view('p')
  local.receive(v, 0)
  const input = local.push({ type: 'drive', x: 1, z: 0 }, 0)
  assert.ok(local.sample(16).x > 0.06)
  local.receive(v, 70)
  assert.ok(local.sample(100).x > 0.4)
  w.act('p', input)
  w.tick(50050)
  local.push({ type: 'stop' }, 100)
  const x = local.sample(100).x
  local.receive(w.view('p'), 120)
  assert.ok(Math.abs(local.sample(180).x - x) < 0.08)
})
test('authoritative motion is limited by ticks, ends on stop, and stale packets cannot restart it', () => {
  const w = start()
  const input = { type: 'drive' as const, x: 1, z: 1, seq: 1 }
  assert.ok(validCommand(input))
  assert.equal(validCommand({ ...input, x: Infinity }), false)
  assert.equal(validCommand({ ...input, seq: 1.1 }), false)
  for (let i = 0; i < 40; i++) w.act('p', input)
  w.tick(50050)
  const first = w.view('p').me
  assert.equal(first.ack, 1)
  assert.ok(Math.abs(Math.hypot(first.x, first.z - 4) - 0.225) < 0.0001)
  w.act('p', { type: 'stop', seq: 2 })
  w.act('p', input)
  w.tick(50100)
  assert.equal(w.view('p').me.x, first.x)
  w.act('p', { ...input, seq: 3 })
  for (let t = 50150; t <= 51500; t += 50) w.tick(t)
  const end = w.view('p').me
  assert.ok(end.x > 1 && end.x < 3)
  w.tick(51550)
  assert.equal(w.view('p').me.x, end.x)
})
test('movement relative to a quarter turn and local obstacle collision', () => {
  const w = start(),
    local = new LocalMotion()
  const d = worldDirection({ x: 0, z: -1 }, Math.PI / 2)
  assert.ok(Math.abs(d.x + 1) < 0.00001 && Math.abs(d.z) < 0.00001)
  const v = w.view('p')
  v.me.z = -6.45
  local.receive(v, 0)
  local.push({ type: 'move', x: 0, z: -15 }, 0)
  assert.equal(local.sample(100).z, -6.5)
  v.me.hp = 0
  local.receive(v, 120)
  assert.equal(local.sample(200).z, v.me.z)
})
test('quick taps between two ticks are visible without gaining extra steps', () => {
  const w = start()
  for (let i = 0; i < 5; i++) {
    w.act('p', { type: 'drive', seq: 2 * i + 1, x: 1, z: 0 })
    w.act('p', { type: 'stop', seq: 2 * i + 2 })
  }
  w.tick(50050)
  assert.equal(w.view('p').me.x, 0.225)
  w.tick(50100)
  assert.equal(w.view('p').me.x, 0.225)
  assert.equal(w.view('p').me.intent, undefined)
})
