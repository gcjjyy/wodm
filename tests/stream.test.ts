import { stage } from './stage'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../server/world'
import { SnapshotStream, readFrame } from '../shared/stream'
import { RemoteMotion } from '../src/movement'
test('ordered snapshot stream restores unchanged sections, clearing values, and full baseline on travel', () => {
  const w = new World()
  w.tick(50000)
  w.join('a', '정보', 0, 0)
  const stream = new SnapshotStream()
  const first = stream.encode(w.view('a'))
  let v = readFrame(undefined, first)
  w.tick(50100)
  const still = stream.encode(w.view('a'))
  assert.ok(still.length < first.length * 0.65)
  v = readFrame(v, still)
  assert.deepEqual(v, JSON.parse(JSON.stringify(w.view('a'))))
  w.join('b', '한밤', 0, 0)
  w.act('a', { type: 'offer', id: 'b', price: 1, amount: 1 })
  v = readFrame(v, stream.encode(w.view('a')))
  assert.ok(v.offer)
  w.act('a', { type: 'cancel' })
  v = readFrame(v, stream.encode(w.view('a')))
  assert.equal(v.offer, null)
  stage(w, 'a', 1)
  v = readFrame(undefined, stream.encode(w.view('a')))
  assert.ok(v.mobs.length)
  w.tick(53000)
  v = readFrame(undefined, stream.encode(w.view('a')))
  assert.deepEqual(v, JSON.parse(JSON.stringify(w.view('a'))))
})
test('remote motion blends through late arrivals and snaps on teleport', () => {
  const track = new RemoteMotion()
  track.receive({ x: 0, z: 4 }, 1000, 0)
  track.receive({ x: 0.45, z: 4 }, 1100, 100)
  assert.ok(Math.abs(track.sample(150).x - 0.225) < 0.0001)
  assert.equal(track.sample(260).x, 0.45)
  track.receive({ x: 1.35, z: 4 }, 1300, 280)
  assert.ok(track.sample(300).x > 0.45 && track.sample(300).x < 1.35)
  track.receive({ x: 14, z: -4 }, 1400, 380)
  assert.equal(track.sample(380).x, 14)
})
