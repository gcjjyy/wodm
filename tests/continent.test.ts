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
  Object.assign(data.players[1].body, { x: -104, z: -16, zone: 1 })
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
  const { w, step, me } = setup(0, 104.91, 16)
  const before = w.view('a'),
    stream = new SnapshotStream()
  assert.equal(before.players.length, 1)
  assert.equal(before.horizon?.find((q) => q.id === 'b')?.x, 106)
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
  assert.ok(Math.abs(after.me.x + 210 - 104.91 - 0.225) < 0.001)
  assert.ok(Math.abs(motion.sample(52).x + 210 - 105) < 0.15)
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
  const { w, step, me } = setup(0, 104, 16)
  w.act('a', { type: 'move', x: 109, z: 16 })
  step(25)
  assert.equal(me().zone, 1)
  assert.equal(me().x, -101)
  for (const [x, z, to] of [
    [161.95, 73, 3],
    [-37.5, -138.5, 7],
  ]) {
    const { w, step, me } = setup(2, x, z)
    const c = { type: 'field', op: 'frontier', zone: to } as const
    assert.ok(validCommand(c))
    w.act('a', c)
    assert.equal(me().zone, 2)
    w.act('a', { type: 'move', x: x * 1.1, z: z * 1.1 })
    step(4)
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
    Object.assign(p.body, { x: -162.45, z: -73, zone: 3, carrying: cargo })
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

import { itinerary } from '../shared/path'
import { approach } from '../shared/physics'
import { nearest, inland, nearEdge, crossingAt } from '../shared/continent'
import { level } from '../src/wilderness'
import { outdoorPopulation } from '../server/simActors'

test('every chart route stays on land, clears scenery and reaches the intended district', () => {
  for (const zone of fields)
    for (const goal of fields) {
      const plan = itinerary(zone, { x: 0, z: 4 }, goal)!
      let p = { x: 0, z: 4 }
      for (const leg of plan.legs) {
        const a = origin(leg.zone)
        for (const end of leg.steps) {
          for (let k = 0; k < 2000 && distance(p, end) > 0.01; k++) {
            approach(p, end, 0.225, leg.zone)
            assert.ok(inland(a.x + p.x, a.z + p.z) >= 0)
            const id = nearest(a.x + p.x, a.z + p.z)
            assert.ok(id === leg.zone || id === leg.next)
          }
          assert.ok(distance(p, end) < 0.02)
        }
        if (leg.next !== undefined) {
          const b = origin(leg.next)
          assert.equal(crossingAt(leg.zone, p)?.to, leg.next)
          const q = { x: p.x + a.x - b.x, z: p.z + a.z - b.z }
          assert.ok(Math.abs(level(leg.zone, p.x, p.z) - level(leg.next, q.x, q.z)) < 0.00001)
          p = q
        }
      }
      assert.equal(plan.legs.at(-1)?.zone, goal)
      assert.ok(distance(p, { x: 0, z: 4 }) < 0.02)
    }
})
test('wilderness is traversable beyond old walls, including behind the museum, but ends at the sea', () => {
  const p = { x: 0, z: -29 }
  for (let i = 0; i < 550; i++) approach(p, { x: -400, z: -29 }, 1, 0)
  assert.ok(p.x < -200 && p.x > -300)
  assert.ok(inland(p.x, p.z) >= 0)
  const pin = { x: 125, z: -63 }
  const plan = itinerary(0, { x: 0, z: 4 }, 4, pin)!
  assert.deepEqual(plan.legs.at(-1)?.steps.at(-1), pin)
  assert.ok(plan.line.at(-1)!.x > 1300)
})
test('wild packs spawn clear of borders and terrain, survive restart and only stream nearby', () => {
  const packs = outdoorPopulation().filter((m) => m.body.id.startsWith('wild-'))
  assert.equal(new Set(packs.map((m) => m.body.id)).size, 126)
  for (const m of packs) {
    assert.equal(nearEdge(m.zone, m.home, 25), undefined)
    assert.ok(!crossingAt(m.zone, m.home))
  }
  const m = packs[0]
  const { w } = setup(m.zone, m.home.x, m.home.z)
  assert.ok(w.view('a').mobs.some((n) => n.id === m.body.id))
  assert.ok(
    !setup(m.zone, 0, 0)
      .w.view('a')
      .mobs.some((n) => n.id.startsWith('wild-') && distance(n, { x: 0, z: 0 }) > 55),
  )
})
