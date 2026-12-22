import { test } from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../server/world'
import { validCommand } from '../server/accounts'
import { borders, origin, fields, routeAcross } from '../shared/continent'
import { distance } from '../shared/physics'
import { routeTo } from '../shared/path'
import { SnapshotStream, readFrame } from '../shared/stream'
import { LocalMotion } from '../src/movement'
function setup(zone: number, x: number, z: number) {
  const seed = new World()
  let time = 100000
  seed.tick(time)
  for (const id of ['a', 'b']) seed.join(id, id, 0, 1)
  const data = seed.save()
  Object.assign(data.players[0].body, { x, z, zone })
  Object.assign(data.players[1].body, { x: -20, z: 4, zone: 1 })
  const w = new World(data)
  for (const id of ['a', 'b']) w.join(id, id, 0, 1)
  w.tick(time)
  return {
    w,
    step(n = 1) {
      while (n--) w.tick((time += 50))
    },
    me: () => w.view('a').me,
  }
}
test('every surface field can be reached via reciprocal exits, outside maps remain separate', () => {
  for (const from of fields)
    for (const to of fields) {
      if (to === from) continue
      const route = routeAcross(from, to)
      assert.equal(route.at(-1)?.to, to)
      let zone = from,
        p = { x: 0, z: 4 }
      for (const e of route) {
        const back = borders[e.to].find((b) => b.to === zone)!
        assert.ok(back)
        assert.ok(routeTo(zone, p, e).length)
        const a = origin(zone),
          b = origin(e.to)
        assert.equal(distance({ x: a.x + e.x, z: a.z + e.z }, { x: b.x + back.x, z: b.z + back.z }), 0)
        zone = e.to
        p = back
      }
    }
  assert.deepEqual(routeAcross(2, 9), [])
})
test('crossing keeps drive and world position continuous, rewards once and changes visibility', () => {
  const { w, step, me } = setup(0, 20.91, 4)
  const before = w.view('a'),
    stream = new SnapshotStream()
  assert.equal(before.players.length, 1)
  assert.equal(before.horizon?.find((q) => q.id === 'b')?.x, 22)
  assert.ok(!('credits' in before.horizon!.find((q) => q.id === 'b')!))
  const frame = readFrame(undefined, stream.encode(before))
  const motion = new LocalMotion()
  motion.receive(frame, 1)
  w.act('a', motion.push({ type: 'drive', x: 1, z: 0 }, 2))
  step()
  const after = readFrame(frame, stream.encode(w.view('a')))
  motion.receive(after, 52)
  assert.equal(after.me.zone, 1)
  assert.equal(after.players.length, 2)
  assert.ok(!after.horizon?.some((q) => q.id === 'b'))
  assert.ok(Math.abs(after.me.x + 42 - 20.91 - 0.225) < 0.001)
  assert.ok(Math.abs(motion.sample(52).x + 42 - 21) < 0.15)
  assert.equal(me().intent?.type, 'drive')
  assert.equal(me().credits, before.me.credits + 30)
  w.act('a', { type: 'drive', x: -1, z: 0, seq: 2 })
  step(2)
  assert.equal(me().zone, 0)
  w.act('a', { type: 'drive', x: 1, z: 0, seq: 3 })
  step(2)
  assert.equal(me().zone, 1)
  assert.equal(me().credits, before.me.credits + 30)
})
test('click target continues past border and east / north PvP require proximity and confirmation', () => {
  const { w, step, me } = setup(0, 20, 4)
  w.act('a', { type: 'move', x: 25, z: 4 })
  step(25)
  assert.equal(me().zone, 1)
  assert.equal(me().x, -17)
  for (const [x, z, to] of [
    [20.95, 4, 3],
    [6, -20.96, 7],
  ]) {
    const { w, step, me } = setup(2, x, z)
    const c = { type: 'field', op: 'frontier', zone: to } as const
    assert.ok(validCommand(c))
    w.act('a', c)
    assert.equal(me().zone, 2)
    w.act('a', { type: 'move', x: x * 1.1, z: z * 1.1 })
    step(2)
    assert.equal(me().zone, 2)
    w.act('a', c)
    assert.equal(me().zone, to)
  }
})

test('border motion cannot take cargo out of the swamp or evade a PvP lock', () => {
  for (const cargo of [false, true]) {
    const seed = new World()
    seed.tick(100000)
    seed.join('a', 'a', 0, 1)
    const data = seed.save(),
      p = data.players[0]
    Object.assign(p.body, { x: -20.95, z: 4, zone: 3, carrying: cargo })
    if (!cargo) p.pvpUntil = 110000
    const w = new World(data)
    w.join('a', 'a', 0, 1)
    w.tick(100000)
    assert.equal(!!w.view('a').me.carrying, cargo)
    w.act('a', { type: 'drive', x: -1, z: 0, seq: 1 })
    w.tick(100050)
    assert.equal(w.view('a').me.zone, 3)
  }
})
