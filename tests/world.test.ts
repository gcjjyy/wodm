import { test } from 'node:test'
import assert from 'node:assert/strict'
import { approach, bountyPayment } from '../server/simMath'

test('diagonal steps respect server travel budget and never overshoot', () => {
  const p = { x: 0, z: 0 }
  approach(p, { x: 30, z: 40 }, 4.5 * 0.05)
  assert.ok(Math.abs(Math.hypot(p.x, p.z) - 0.225) < 1e-9)
  approach(p, { x: 0, z: 0 }, 1)
  assert.deepEqual(p, { x: 0, z: 0 })
  approach(p, p, 1)
  assert.deepEqual(p, { x: 0, z: 0 })
})

test('bounties pay 70% of seized money, never mint money or reward a recent trade partner', () => {
  assert.deepEqual(bountyPayment(50, 320, false), { confiscate: 320, pay: 224 })
  assert.deepEqual(bountyPayment(50, 1000, false), { confiscate: 500, pay: 350 })
  assert.deepEqual(bountyPayment(50, 0, false), { confiscate: 0, pay: 0 })
  assert.equal(bountyPayment(40, 4000, false), undefined)
  assert.equal(bountyPayment(50, 320, true), undefined)
})

test('altar blocks entry from the front and sides in town only', () => {
  const p = { x: 0, z: -6.4 }
  approach(p, { x: 0, z: -9 }, 0.225, 0)
  assert.equal(p.z, -6.5)
  approach(p, { x: 0, z: -9 }, 0.225, 1)
  assert.ok(p.z < -6.5)
  const q = { x: -5.3, z: -9 }
  approach(q, { x: -5, z: -9 }, 0.225, 0)
  assert.equal(q.x, -5.2)
})

import { World } from '../server/world.js'
import { jobs, races } from '../shared/catalog.js'
import type { Cmd, View } from '../shared/protocol.js'

function setup() {
  let now = 1_800_000_000_000
  let sim = new World()
  sim.tick(now)
  const join = (id: string, race = 0, job = 0) => sim.join(id, id, race, job)
  join('alice')
  join('bob')
  return {
    join,
    step(ms = 50) {
      for (let dt = 0; dt < ms; dt += 50) sim.tick((now += 50))
    },
    restart() {
      sim = new World(JSON.parse(JSON.stringify(sim.save())))
      sim.tick((now += 50))
      join('alice', 1, 1)
      join('bob')
    },
    leave: (id = 'alice') => sim.leave(id),
    view: (id = 'alice'): View => sim.view(id),
    act: (cmd: Cmd, id = 'alice') => sim.act(id, cmd),
  }
}

test('character stats derive only from stored race and job, names and private inventory are not leaked', () => {
  const { join, view, step, act, restart } = setup()
  for (const [i, race] of races.entries())
    for (const [j, job] of jobs.entries()) {
      const id = 'hero' + i + '-' + j
      join(id, i, j)
      const { me } = view(id)
      assert.equal(me.maxHp, race.hp + job.hp)
      assert.equal(me.mp, race.mp + job.mp)
    }
  assert.equal(view().players.length, 82)
  for (const p of view().players) assert.ok(!('credits' in p))
  act({ type: 'chat', text: '달빛 사냥터 모집' })
  assert.ok(view('bob').messages.at(-1)?.includes('달빛 사냥터 모집'))
  act({ type: 'move', x: 0, z: 18 })
  step(50)
  assert.ok(view().me.z > 4 && view().me.z <= 4.26)
  act({ type: 'stop' })
  const z = view().me.z
  step(500)
  assert.equal(view().me.z, z)
  act({ type: 'move', x: Infinity, z: NaN })
  step(100)
  assert.equal(view().me.z, z)
  restart()
  assert.equal(view().me.race, 0)
  assert.equal(view().me.job, 0)
  assert.equal(view().me.z, z)
})

test('town-only material spending, repeatability and durable upgrades', () => {
  const { act, view, restart } = setup()
  act({ type: 'travel', zone: 1 })
  act({ type: 'enhance' })
  act({ type: 'buy' })
  assert.equal(view().me.credits, 180)
  act({ type: 'travel', zone: 0 })
  act({ type: 'enhance' })
  act({ type: 'enhance' })
  act({ type: 'buy' })
  act({ type: 'exhibit' })
  restart()
  const { me } = view()
  assert.equal(me.credits, 108)
  assert.equal(me.ore, 0)
  assert.equal(me.plus, 1)
  assert.equal(me.potions, 6)
  assert.equal(me.exhibit, false)
})

test('sale requires stated buyer, money and stock at commit, cannot settle twice', () => {
  const { act, view, step, restart } = setup()
  for (const price of [-20, 0, NaN, Infinity, 0.3]) {
    act({ type: 'offer', id: 'bob', amount: 1, price })
    assert.equal(view().offer, null)
  }
  act({ type: 'offer', id: 'bob', amount: 1, price: 31 })
  assert.equal(view('bob').offer?.seller, 'alice')
  const offerId = view('bob').offer!.id
  act({ type: 'accept', offerId })
  assert.equal(view().me.ore, 1)
  act({ type: 'accept', offerId }, 'bob')
  act({ type: 'accept', offerId }, 'bob')
  assert.equal(view('bob').me.ore, 2)
  assert.equal(view('bob').me.credits, 149)
  assert.equal(view().me.credits, 211)
  assert.equal(view().me.ore, 0)
  act({ type: 'offer', id: 'alice', amount: 2, price: 9 }, 'bob')
  act({ type: 'enhance' }, 'bob')
  act({ type: 'accept', offerId: view().offer!.id })
  assert.equal(view().me.ore, 0)
  act({ type: 'offer', id: 'alice', amount: 1, price: 9 }, 'bob')
  step(61_000)
  assert.equal(view().offer, null)
  restart()
  assert.equal(view('bob').me.ore, 1)
  assert.equal(view().me.credits, 211)
})

test('one shared disk survives restart, cannot be taken home, pays once, returns on a timer', () => {
  const { act, view, step, restart } = setup()
  for (const id of ['alice', 'bob']) {
    act({ type: 'travel', zone: 3 }, id)
    act({ type: 'pickup' }, id)
    assert.ok(!view(id).me.carrying)
    act({ type: 'move', x: 0, z: -15 }, id)
  }
  step(6500)
  act({ type: 'pickup' })
  act({ type: 'pickup' }, 'bob')
  assert.equal(view().me.carrying, true)
  assert.ok(!view('bob').me.carrying)
  assert.equal(view().disk, null)
  act({ type: 'travel', zone: 0 })
  assert.equal(view().me.zone, 3)
  restart()
  assert.equal(view().me.carrying, true)
  act({ type: 'deliver' })
  assert.equal(view().me.carrying, true)
  act({ type: 'move', x: 0, z: 15 })
  step(8000)
  act({ type: 'deliver' })
  act({ type: 'deliver' })
  assert.equal(view().me.credits, 380)
  assert.equal(view().me.ore, 4)
  assert.ok(!view().me.carrying)
  step(30_000)
  assert.deepEqual(view().disk, { x: 0, z: -15 })
})

test('disk stays on disconnected body for 20s, drops at last location if they leave', () => {
  const { act, view, step, leave, join } = setup()
  act({ type: 'travel', zone: 3 })
  act({ type: 'travel', zone: 3 }, 'bob')
  act({ type: 'move', x: 0, z: -15 })
  step(6500)
  act({ type: 'pickup' })
  leave()
  step(19_000)
  assert.equal(view('bob').disk, null)
  assert.equal(view('bob').players.length, 2)
  step(1000)
  assert.equal(view('bob').players.length, 1)
  assert.deepEqual(view('bob').disk, { x: 0, z: -15 })
  join('alice')
  assert.ok(!view().me.carrying)
})

test('only swamp permits explicit player hostility; accidental or cross-zone hits do not land', () => {
  const { act, view, step } = setup()
  const attack: Cmd = { type: 'attack', id: 'bob', pvp: true }
  const hp = view('bob').me.hp
  for (const zone of [0, 1, 2]) {
    act({ type: 'travel', zone })
    act({ type: 'travel', zone }, 'bob')
    act(attack)
    act({ type: 'skill', index: 0, id: 'bob', pvp: true })
    step()
    assert.equal(view('bob').me.hp, hp)
  }
  act({ type: 'travel', zone: 3 })
  act(attack)
  step()
  assert.equal(view('bob').me.hp, hp)
  act({ type: 'travel', zone: 3 }, 'bob')
  act({ type: 'attack', id: 'bob' })
  step()
  assert.equal(view('bob').me.hp, hp)
  act(attack)
  step()
  assert.ok(view('bob').me.hp < hp)
  assert.equal(view().me.crime, 10)
  assert.equal(view().me.redUntil, view().now + 90_000)
  assert.equal(view('bob').me.pvpUntil, view().now + 15_000)
  assert.equal(view('bob').players.find((p) => p.id === 'alice')?.redUntil, view().now + 90_000)
  assert.equal(view().me.bounty, 100)
  act({ type: 'travel', zone: 0 })
  assert.equal(view().me.zone, 3)
  act({ type: 'attack', id: 'alice', pvp: true }, 'bob')
  step(2500)
  assert.equal(view('bob').me.crime, 0)
  assert.equal(view().me.crime, 10)
})

test('killing a civilian earns wanted status; bounty hunter receives a share of seized funds', () => {
  const { act, view, step, join } = setup()
  for (const id of ['alice', 'bob']) act({ type: 'travel', zone: 3 }, id)
  act({ type: 'attack', id: 'bob', pvp: true })
  step(40_000)
  assert.equal(view('bob').me.hp, 0)
  assert.equal(view().me.crime, 50)
  join('eve')
  act({ type: 'travel', zone: 3 }, 'eve')
  act({ type: 'attack', id: 'alice', pvp: true }, 'eve')
  step(40_000)
  assert.equal(view().me.hp, 0)
  assert.equal(view('eve').me.credits, 306)
  assert.equal(view().me.credits, 0)
  assert.ok((view().me.detainedUntil ?? 0) > view().now)
  act({ type: 'revive' })
  act({ type: 'travel', zone: 3 })
  assert.equal(view().me.zone, 0)
})

test('hunting enables one-time exhibit, shared kills, potions and level advancement', () => {
  const { act, view, step } = setup()
  act({ type: 'travel', zone: 1 })
  act({ type: 'travel', zone: 1 }, 'bob')
  const first = view()
  assert.ok(first.mobs.some((m) => m.boss))
  for (let i = 0; i < 3; i++) {
    const mob = view().mobs.find((m) => !m.boss && m.hp > 0)!
    act({ type: 'attack', id: mob.id })
    act({ type: 'attack', id: mob.id }, 'bob')
    for (let t = 0; t < 500 && view().me.kills <= i; t++) step()
    assert.equal(view().me.kills, i + 1)
  }
  assert.ok(view().me.level > 1)
  assert.equal(view('bob').me.kills, 3)
  const money = view().me.credits
  act({ type: 'travel', zone: 0 })
  act({ type: 'exhibit' })
  act({ type: 'exhibit' })
  assert.equal(view().me.exhibit, true)
  assert.equal(view().me.credits, money + 150)
})

test('skills take MP only on a valid cast, enforce level gates and cannot bypass cooldown', () => {
  const { act, view, step } = setup()
  act({ type: 'travel', zone: 1 })
  const id = view().mobs[0].id
  const initial = view().me
  act({ type: 'skill', id, index: 5 })
  step(500)
  assert.equal(view().me.mp, initial.maxMp)
  act({ type: 'skill', id, index: 0 })
  for (let i = 0; i < 300 && !view().me.cds[0]; i++) step()
  const ready = view().me.cds[0]
  assert.ok(ready > view().now)
  assert.ok(view().me.mp < initial.maxMp)
  act({ type: 'skill', id, index: 0 })
  step(100)
  assert.equal(view().me.cds[0], ready)
})

test('new arrivals and re-entry never put a second hero directly on a visible player', () => {
  const { view, act } = setup()
  for (const zone of [0, 1, 2, 3]) {
    act({ type: 'travel', zone })
    act({ type: 'travel', zone }, 'bob')
    const a = view().me,
      b = view('bob').me
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 1.5)
  }
})

test('overlapping actions in one tick preserve defensive cooldowns and apply genuine skill effects', () => {
  const now = 1_800_000_000_000
  for (const [j, job] of jobs.entries()) {
    for (const [i, skill] of job.skills.entries()) {
      const initial = new World()
      initial.tick(now)
      initial.join('caster', '초승달', 0, j)
      initial.act('caster', { type: 'travel', zone: 1 })
      const snapshot = initial.save()
      const caster = snapshot.players[0].body
      caster.level = Math.max(10, skill.level)
      caster.maxHp += (caster.level - 1) * 16
      caster.hp = 60
      caster.z = skill.kind === 'blink' ? 11 : 8
      // Keep one nearby secondary target but leave the rest outside blast radius.
      snapshot.mobs[0].body.hp = snapshot.mobs[0].body.maxHp = 800
      snapshot.mobs[1].body.x = 2
      snapshot.mobs[1].body.z = 6
      const [first, second] = snapshot.mobs.map((m) => m.body.id)
      const sim = new World(snapshot)
      sim.tick(now)
      sim.join('caster', '초승달', 0, j)
      const view = () => sim.view('caster')
      const before = view()
      sim.act('caster', { type: 'skill', index: i, id: first })
      sim.tick(now + 50)
      const { me, mobs } = view()
      const remaining = (id: string) => mobs.find((m) => m.id === id)?.hp ?? 0
      const lost = before.mobs[0].hp - remaining(first)
      assert.ok(me.cds[i] > now, skill.name)
      assert.equal(me.mp, before.me.mp - skill.mp, skill.name)
      if (skill.range > 0) assert.ok(lost > 0, skill.name)
      if (skill.kind === 'aoe') assert.ok(remaining(second) < before.mobs[1].hp, skill.name)
      if (skill.kind === 'blink') assert.ok(me.z < 8, skill.name)
      if (skill.kind === 'drain') assert.equal(me.hp, 60 + Math.floor(lost / 2), skill.name)
      if (skill.kind === 'heal') assert.ok(me.hp > 60, skill.name)
      if (skill.kind === 'stun') assert.equal(mobs[0].stunUntil, now + 1050, skill.name)
      if (skill.kind === 'guard') assert.equal(me.guardUntil, now + 5000, skill.name)
      if (skill.kind === 'slow') {
        assert.equal(mobs[0].slowUntil, now + 3050)
        sim.tick(now + 100)
        assert.ok(view().mobs[0].z > 6 && view().mobs[0].z < 6.1, skill.name)
      }
      if (skill.kind === 'haste') {
        assert.equal(me.hasteUntil, now + 5000)
        sim.act('caster', { type: 'move', x: 10, z: 8 })
        sim.tick(now + 100)
        assert.ok(view().me.x > 0.3, skill.name)
      }
    }
  }
})

test('a potion heals 18% once within twelve seconds, never at full health', () => {
  const { act, step, view } = setup()
  act({ type: 'potion' })
  assert.equal(view().me.potions, 5)
  act({ type: 'travel', zone: 3 })
  act({ type: 'travel', zone: 3 }, 'bob')
  act({ type: 'attack', id: 'alice', pvp: true }, 'bob')
  step(6000)
  const initial = view().me
  act({ type: 'potion' })
  act({ type: 'potion' })
  const { me, now } = view()
  assert.equal(me.potions, 4)
  assert.equal(me.potionAt, now + 12000)
  assert.equal(me.hp, initial.hp + 41)
})

test('a dropped disk transfers at most once and the old carrier cannot claim a reward', () => {
  const { act, step, view } = setup()
  for (const id of ['alice', 'bob']) {
    act({ type: 'travel', zone: 3 }, id)
    act({ type: 'move', x: 0, z: -15 }, id)
  }
  step(7000)
  act({ type: 'pickup' })
  act({ type: 'attack', id: 'alice', pvp: true }, 'bob')
  step(40_000)
  assert.equal(view().me.hp, 0)
  assert.ok(!view().me.carrying)
  assert.deepEqual(view('bob').disk, { x: 0, z: -15 })
  act({ type: 'pickup' }, 'bob')
  act({ type: 'revive' })
  act({ type: 'deliver' })
  assert.equal(view().me.credits, 180)
  assert.equal(view('bob').me.carrying, true)
})

test('defeated monster despawns, then reappears at home with full HP', () => {
  const { act, step, view } = setup()
  act({ type: 'travel', zone: 1 })
  const first = view().mobs[0]
  act({ type: 'attack', id: first.id })
  step(6000)
  assert.ok(!view().mobs.some((m) => m.id === first.id))
  step(12_000)
  const revived = view().mobs.find((m) => m.id === first.id)!
  assert.equal(revived.hp, first.maxHp)
  assert.equal(revived.z, first.z)
  assert.equal(view().me.target, '')
})

test('stale acceptance cannot purchase a more expensive replacement proposal', () => {
  const { act, view } = setup()
  act({ type: 'offer', id: 'bob', amount: 1, price: 12 })
  const original = view('bob').offer!.id
  act({ type: 'cancel' })
  act({ type: 'offer', id: 'bob', amount: 1, price: 170 })
  act({ type: 'accept', offerId: original }, 'bob')
  assert.equal(view('bob').me.credits, 180)
  const replacement = view('bob').offer!.id
  assert.notEqual(replacement, original)
  act({ type: 'accept', offerId: replacement }, 'bob')
  assert.equal(view('bob').me.credits, 10)
})

test('recent trading partners cannot collect or erase a bounty from each other', () => {
  const { act, step, view, join } = setup()
  act({ type: 'offer', id: 'bob', amount: 1, price: 12 })
  act({ type: 'accept', offerId: view('bob').offer!.id }, 'bob')
  join('other')
  for (const id of ['alice', 'bob', 'other']) act({ type: 'travel', zone: 3 }, id)
  act({ type: 'attack', id: 'other', pvp: true })
  step(40_000)
  assert.equal(view().me.crime, 50)
  act({ type: 'attack', id: 'alice', pvp: true }, 'bob')
  step(40_000)
  assert.equal(view().me.hp, 0)
  assert.equal(view().me.crime, 50)
  assert.equal(view('bob').me.credits, 168)
})

test('all eight ancestry powers are usable from level one, have distinct effects, persist cooldowns and cannot stack', () => {
  const now = 1_800_000_000_000
  const world = new World()
  world.tick(now)
  for (let i = 0; i < 8; i++) world.join('r' + i, '종족' + i, i, 0)
  const data = world.save()
  for (const p of data.players) {
    p.body.hp = 75
    p.body.mp = 10
    p.body.cds = [now + 8000, now + 2000, now - 10, 0, 0, 0]
    p.slowUntil = now + 2000
  }
  const sim = new World(data)
  for (let i = 0; i < 8; i++) {
    const id = 'r' + i
    sim.join(id, id, i, 0)
    sim.act(id, { type: 'trait' })
    const { me } = sim.view(id)
    assert.equal(me.traitAt, now + 40000)
    sim.act(id, { type: 'trait' })
    assert.deepEqual(sim.view(id).me, me)
    if (i !== 0 && i !== 7) assert.equal(me.mp, 10)
    switch (i) {
      case 0:
        assert.equal(me.hp, 120)
        assert.equal(me.mp, 30)
        break
      case 1:
        assert.equal(me.hasteUntil, now + 5000)
        break
      case 2:
        assert.equal(me.guardUntil, now + 5000)
        break
      case 3:
        assert.deepEqual(me.cds, [now + 8000, 0, now - 10, 0, 0, 0])
        break
      case 4:
        assert.equal(me.hp, 161)
        break
      case 5:
        assert.deepEqual(me.cds, [0, 0, 0, 0, 0, 0])
        assert.equal(me.hp, 43)
        break
      case 6:
        assert.equal(me.guardUntil, now + 3000)
        assert.equal(me.hasteUntil, now + 3000)
        break
      case 7:
        assert.equal(me.mp, 70)
        assert.equal(me.slowUntil, 0)
        break
    }
  }
  const again = new World(JSON.parse(JSON.stringify(sim.save())))
  again.join('r0', '종족0', 0, 0)
  again.act('r0', { type: 'trait' })
  assert.equal(again.view('r0').me.hp, 120)
  assert.equal(again.view('r0').me.traitAt, now + 40000)
})

test('race powers with no benefit or a lethal HP cost retain their charges', () => {
  const now = 1_800_000_000_000
  const world = new World()
  world.tick(now)
  for (const race of [0, 3, 4, 5, 7]) {
    const id = 'r' + race
    world.join(id, id, race, 0)
    const before = world.view(id).me
    world.act(id, { type: 'trait' })
    assert.deepEqual(world.view(id).me, before)
  }
  const save = world.save()
  const machine = save.players.find((p) => p.body.race === 5)!
  machine.body.hp = 32
  machine.body.cds[0] = now + 2000
  const sim = new World(save)
  sim.join('r5', 'r5', 5, 0)
  sim.act('r5', { type: 'trait' })
  assert.equal(sim.view('r5').me.cds[0], now + 2000)
  assert.equal(sim.view('r5').me.hp, 32)
})

test('spectators see the skill and exact target that produced a hit, then ordinary swings', () => {
  const { view, act, step } = setup()
  act({ type: 'travel', zone: 1 })
  act({ type: 'travel', zone: 1 }, 'bob')
  const id = view().mobs[0].id
  act({ type: 'skill', id, index: 0 })
  step(600)
  const watch = () => view('bob').players.find((p) => p.id === 'alice')!
  assert.equal(watch().hitId, id)
  assert.equal(watch().effect, 'hit')
  step(1200)
  assert.equal(watch().effect, undefined)
  assert.equal(watch().hitId, id)
})
