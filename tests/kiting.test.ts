import { stage } from './stage'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validCommand } from '../server/accounts'
import { World } from '../server/world'
import { jobs } from '../shared/catalog'
import type { Cmd } from '../shared/protocol'

const attack = { type: 'attack', id: 'foe', pvp: true } as const
const shot = { type: 'skill', index: 0, id: 'foe', pvp: true } as const
const right = { type: 'drive', x: 1, z: 0 } as const
const near = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 0.0001, actual + ' vs ' + expected)

function fixture(range = 6, job = 1, zone = 3) {
  let now = 1_800_000_000_000
  const initial = new World()
  initial.tick(now)
  initial.join('archer', '명사수', 0, job)
  initial.join('foe', '추격자', 0, 0)
  const seed = initial.save()
  const [archer, foe] = seed.players
  Object.assign(archer.body, { x: 0, z: range, zone, level: 10 })
  Object.assign(foe.body, { x: 0, z: 0, zone, maxHp: 1000, hp: 1000 })
  const w = new World(seed)
  w.join('archer', '명사수', 0, job)
  w.join('foe', '추격자', 0, 0)
  w.tick(now)
  w.act('archer', { type: 'pace', walking: true })
  const me = () => w.view('archer').me
  const victim = () => w.view('foe').me
  const act = (cmd: Cmd, id = 'archer') => w.act(id, cmd)
  const step = (ms = 50) => {
    for (let i = 0; i < ms; i += 50) w.tick((now += 50))
  }
  return { w, me, victim, act, step, now: () => now }
}

test('a moving shot keeps keyboard velocity, faces the target and survives drive refreshes', (t) => {
  // Keep the second PvP basic attack inside its hit chance for this movement test.
  t.mock.method(Math, 'random', () => 0.5)
  const { w, me, victim, act, step, now } = fixture()
  act({ ...right, seq: 1 })
  act(attack)
  step()
  const first = me()
  near(first.x, 0.225)
  near(first.z, 6)
  near(first.angle, Math.atan2(-first.x, -first.z))
  assert.equal(first.hitId, 'foe')
  assert.deepEqual(first.intent, right)
  const observer = w.view('foe').players.find((p) => p.id === 'archer')!
  near(observer.angle, first.angle)
  assert.equal(observer.hitId, 'foe')
  const health = victim().hp
  for (let i = 0; i < 4; i++) {
    act({ ...right, seq: i + 2 })
    step(250)
  }
  assert.equal(me().target, 'foe')
  near(me().x, 21 * 0.225)
  assert.equal(victim().hp, health)
  step(200)
  assert.equal(me().attackAt, now())
  assert.ok(victim().hp < health)
  near(me().angle, Math.atan2(-me().x, -me().z))
})

test('release is sequenced, honors a one-step tap, keeps attacks and never restarts a chase', () => {
  assert.ok(validCommand({ type: 'release', seq: 2 }))
  for (const seq of [0, -1, 1.5, 'a', Infinity]) assert.equal(validCommand({ type: 'release', seq }), false)
  const { me, act, step, victim } = fixture(18)
  act(attack)
  step()
  near(me().z, 18 - 0.225)
  act({ ...right, seq: 2 })
  act({ type: 'release', seq: 3 })
  act({ ...right, seq: 2 })
  step()
  assert.equal(me().ack, 3)
  near(me().x, 0.225)
  step(1500)
  near(me().z, 18 - 0.225)
  near(me().x, 0.225)
  assert.equal(me().target, 'foe')
  assert.equal(me().intent, undefined)
  assert.equal(victim().hp, 1000)
  act(attack)
  step(2000)
  assert.ok(victim().hp < 1000)
  act({ type: 'stop', seq: 4 })
  assert.equal(me().target, '')
  const hp = victim().hp
  step(2000)
  assert.equal(victim().hp, hp)
})

test('click destinations and attack commands are independent in both orders, including late key release', () => {
  for (const first of [true, false]) {
    const { me, act, step, victim } = fixture()
    const move = { type: 'move', x: 18, z: 6 } as const
    if (first) act(attack)
    act(move)
    if (!first) act(attack)
    act({ type: 'release', seq: 1 })
    step()
    assert.equal(me().target, 'foe')
    assert.deepEqual(me().intent, move)
    assert.ok(victim().hp < 1000)
    step(5500)
    near(me().x, 18)
    near(me().z, 6)
    assert.equal(me().intent, undefined)
    assert.equal(me().target, 'foe')
  }
})

test('out-of-range skills queue once, then fire without stopping when in range and charge once', () => {
  const { me, act, step, victim, now } = fixture(16)
  const move = { type: 'move', x: 0, z: -2 } as const
  act(move)
  act(shot)
  const mp = me().mp
  step(850)
  assert.equal(me().pendingSkill, 0)
  assert.equal(me().mp, mp)
  assert.equal(me().cds[0], 0)
  assert.equal(victim().hp, 1000)
  step()
  assert.ok(victim().hp < 1000)
  assert.equal(me().pendingSkill, undefined)
  assert.equal(me().mp, mp - jobs[1].skills[0].mp)
  assert.equal(me().cds[0], now() + 3000)
  assert.deepEqual(me().intent, move)
  const health = victim().hp
  act(shot)
  step(500)
  assert.equal(victim().hp, health)
  near(me().z, 16 - 28 * 0.225)
})

test('shorter skill waiting on range permits ordinary shots, then expires with no mana spend or surprise cast', () => {
  const { me, act, step, victim } = fixture(9.5, 7)
  const mp = me().mp
  act({ ...right, seq: 1 })
  act({ ...shot, index: 1 })
  step()
  assert.equal(me().pendingSkill, 1)
  assert.equal(me().effect, undefined)
  assert.ok(victim().hp < 1000)
  act({ type: 'release', seq: 2 })
  step(2950)
  assert.equal(me().pendingSkill, undefined)
  assert.equal(me().mp, mp)
  assert.equal(me().cds[1], 0)
  assert.equal(me().target, 'foe')
  near(me().z, 9.5)
  act({ type: 'move', x: 0, z: 4 })
  step(2000)
  assert.equal(me().cds[1], 0)
})

test('manual input cancels automatic approach, release holds position and stop cancels a waiting skill', () => {
  const { me, act, step, victim } = fixture(20)
  act(shot)
  step(300)
  near(me().z, 20 - 6 * 0.225)
  act({ ...right, seq: 1 })
  step(100)
  act({ type: 'release', seq: 2 })
  step(1000)
  assert.equal(me().pendingSkill, 0)
  near(me().z, 20 - 6 * 0.225)
  near(me().x, 0.45)
  act({ type: 'stop', seq: 3 })
  act({ type: 'move', x: 0, z: 4, seq: 4 })
  step(4000)
  assert.equal(me().pendingSkill, undefined)
  assert.equal(me().target, '')
  assert.equal(victim().hp, 1000)
})

test('losing a target to travel or defeat clears attack and skill without canceling movement', () => {
  const { w, act, step, me } = fixture(20)
  act({ type: 'move', x: 18, z: 20 })
  act(shot)
  stage(w, 'foe', 0)
  step(1000)
  assert.equal(me().target, '')
  assert.equal(me().pendingSkill, undefined)
  near(me().x, 4.5)
  const pve = fixture(8, 1, 1)
  const mob = pve.w.view('archer').mobs[0]
  pve.act({ type: 'attack', id: mob.id })
  pve.act({ type: 'move', x: 20, z: 8 })
  pve.step(2500)
  assert.equal(pve.me().target, '')
  assert.ok(!pve.w.view('archer').mobs.some((m) => m.id === mob.id))
  near(pve.me().x, 11.25)
})

test('non-opted PvP is never queued or inferred from motion; stationary direct skill still approaches', () => {
  const { me, act, step, victim } = fixture(18)
  act(right)
  act({ ...shot, pvp: false })
  act({ type: 'attack', id: 'foe' })
  step(700)
  assert.equal(me().target, '')
  assert.equal(me().pendingSkill, undefined)
  assert.equal(victim().hp, 1000)
  act(shot)
  step(2000)
  assert.ok(victim().hp < 1000)
  assert.ok(me().cds[0] > 0)
  assert.equal(me().crime, 10)
})

test('a basic-attack refresh in the same tick cannot erase a moving skill aimed at the same enemy', () => {
  const { me, act, step, victim, now } = fixture()
  const mp = me().mp
  act({ ...right, seq: 1 })
  act(shot)
  act(attack)
  step()
  near(me().x, 0.225)
  assert.equal(me().effect, 'hit')
  assert.equal(me().mp, mp - jobs[1].skills[0].mp)
  assert.equal(me().skillAt, now() + 500)
  const health = victim().hp
  act({ ...shot, index: 1 })
  step(450)
  assert.equal(me().cds[1], 0)
  assert.equal(victim().hp, health)
  step()
  act({ ...shot, index: 1 })
  step()
  assert.ok(me().cds[1] > 0)
  assert.ok(victim().hp < health)
})

test('self spells and a delayed hostile cast both respect global cooldown while continuing movement', () => {
  const { me, act, step, now } = fixture()
  act({ ...right, seq: 1 })
  act(shot)
  act({ type: 'skill', index: 2, id: '' })
  assert.equal(me().skillAt, now() + 500)
  assert.equal(me().pendingSkill, 0)
  assert.ok(me().hasteUntil! > now())
  step(450)
  assert.equal(me().cds[0], 0)
  near(me().x, 9 * 0.225 * 1.35)
  assert.equal(me().target, 'foe')
  step()
  assert.equal(me().effect, 'hit')
  assert.equal(me().pendingSkill, undefined)
  assert.equal(me().skillAt, now() + 500)
})

test('drive packets cannot extend queued deadlines, and travel clears both manual intent and attack', () => {
  const { me, act, step, w } = fixture(20)
  act({ ...right, seq: 1 })
  act(shot)
  for (let i = 2; i <= 16; i++) {
    step(200)
    act({ ...right, seq: i })
  }
  assert.equal(me().pendingSkill, undefined)
  assert.equal(me().cds[0], 0)
  assert.equal(me().target, 'foe')
  assert.equal(me().intent?.type, 'drive')
  assert.ok(w.view('archer').messages.some((x) => x.includes('사거리 12m')))
  assert.ok(w.view('archer').messages.some((x) => x.includes('대기 시간')))
  act(shot)
  stage(w, 'archer', 0)
  assert.equal(me().target, '')
  assert.equal(me().pendingSkill, undefined)
  assert.equal(me().intent, undefined)
})

test('moving melee and dash attacks respect their own ranges and preserve the waypoint after a dash', () => {
  const { me, act, step, victim } = fixture(6, 4)
  act({ type: 'move', x: 4, z: 6 })
  act(attack)
  step(100)
  assert.equal(victim().hp, 1000)
  near(me().z, 6)
  act({ ...shot, index: 1 })
  step()
  assert.ok(victim().hp < 1000)
  near(Math.hypot(me().x, me().z), 1.3)
  assert.deepEqual(me().intent, { type: 'move', x: 4, z: 6 })
  step(2500)
  near(me().x, 4)
  near(me().z, 6)
})
