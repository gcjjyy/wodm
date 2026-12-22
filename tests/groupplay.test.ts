import { stage } from './stage'
import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../server/world.js'
import { gainXp } from '../server/simActors.js'
import { validCommand } from '../server/accounts.js'
import type { Cmd } from '../shared/protocol.js'

const names = { leader: '북쪽별', partner: '남쪽별', observer: '서쪽별' } as const
type Id = keyof typeof names

// Keep damage comparisons and two-hit fixtures independent of random critical hits.
// The test runner restores this process-local roll after each case.
beforeEach((t) => {
  if ('mock' in t) t.mock.method(Math, 'random', () => 0.75)
})

function session(veterans = false) {
  let world = new World()
  let now = 1_800_000_000_000
  const join = () => {
    world.tick(now)
    for (const id of Object.keys(names) as Id[]) world.join(id, names[id], 0, 1)
  }
  const restore = () => {
    world = new World(JSON.parse(JSON.stringify(world.save())))
    join()
  }
  join()
  if (veterans) {
    // Use normal growth to seed two level-10 hunters at the first boot-disk unlock.
    const snapshot = world.save()
    for (const p of snapshot.players) if (p.body.id !== 'observer') gainXp(p.body, 1116)
    world = new World(snapshot)
    join()
  }
  const act = (id: Id, cmd: Cmd) => {
    assert(validCommand(cmd), 'wire parser must accept ' + JSON.stringify(cmd))
    world.act(id, cmd)
  }
  const me = (id: Id) => world.view(id).me
  const info = (id: Id) => world.view(id).social
  const wait = (ms = 50) => {
    for (let t = 0; t < ms; t += 50) world.tick((now += 50))
  }
  const place = (id: Id, zone: number) => stage(world, id, zone)
  const travel = (zone: number) => {
    for (const id of ['leader', 'partner'] as const) {
      place(id, zone)
      assert.equal(me(id).zone, zone)
    }
  }
  const party = () => {
    act('leader', { type: 'social', op: 'invite', group: 'party', name: names.partner })
    assert.equal(info('partner').invites.length, 1)
    const id = info('partner').invites[0].id
    act('observer', { type: 'social', op: 'accept', id })
    assert.equal(info('observer').party, null)
    act('partner', { type: 'social', op: 'accept', id })
    assert.equal(info('partner').party?.members.length, 2)
    assert.equal(info('leader').party?.id, info('partner').party?.id)
  }
  const hunt = (both = false, boss = false) => {
    const victim = world.view('leader').mobs.find((m) => !!m.boss === boss)
    assert(victim)
    act('leader', { type: 'attack', id: victim.id })
    if (both) act('partner', { type: 'attack', id: victim.id })
    for (let i = 0; i < 600; i++) {
      wait()
      if (!world.view('leader').mobs.some((m) => m.id === victim.id)) return
    }
    assert.fail('combat did not resolve against ' + victim.name)
  }
  return {
    act,
    travel,
    place,
    party,
    hunt,
    me,
    info,
    wait,
    restore,
    leave: (id: Id) => world.leave(id),
    view: (id: Id) => world.view(id),
  }
}

test('a dual-contributor party receives exactly one share per kill; the bystander gets none', () => {
  const { party, travel, place, hunt, me, act, restore, info, view } = session()
  party()
  travel(1)
  place('observer', 1)
  hunt(true)
  for (const id of ['leader', 'partner'] as const) {
    // A 15% party bonus splits 12 XP and 28 credits into two shares, rounded up.
    assert.equal(me(id).xp, 7)
    assert.equal(me(id).credits, 197)
    assert.equal(me(id).ore, 2)
    assert.equal(me(id).kills, 1)
  }
  assert.equal(me('observer').kills, 0)
  assert.equal(me('observer').xp, 0)
  assert.equal(me('observer').credits, 180)
  restore()
  assert.equal(info('partner').party?.members.length, 2)
  hunt(true)
  hunt(true)
  assert.equal(me('partner').kills, 3)
  travel(0)
  act('partner', { type: 'exhibit' })
  act('partner', { type: 'talk', index: 0 })
  act('partner', { type: 'quest', op: 'choice', index: 0, choice: 1 })
  assert(me('partner').exhibit)
  assert(!me('leader').exhibit)
  assert.equal(me('partner').potions, 8)
  assert.equal(me('partner').quests?.decisions[0], 2)
  assert(!view('leader').players.some((b) => 'quests' in b))
})

test('distant, disconnected and cross-zone party members never dilute a solo reward', () => {
  for (const condition of ['distant', 'offline', 'other zone']) {
    const { party, travel, place, hunt, me, act, leave, wait } = session()
    party()
    travel(1)
    // Establish fresh combat participation so each exclusion is tested independently of idleness.
    hunt(true)
    assert.equal(me('partner').xp, 7)
    if (condition === 'offline') leave('partner')
    if (condition === 'other zone') place('partner', 2)
    if (condition === 'distant') {
      act('partner', { type: 'move', x: 21, z: -21 })
      wait(9000)
      assert.equal(me('partner').x, 21)
      assert.equal(me('partner').z, -21)
    }
    hunt()
    assert.equal(me('leader').xp, 19, condition)
    assert.equal(me('partner').xp, 7, condition)
    assert.equal(me('partner').kills, 1, condition)
  }
})

test('workshop hunts progress both journals; dungeon puzzles, turn-ins and one-time rewards are personal', () => {
  const { party, travel, hunt, me, act, restore } = session(true)
  party()
  travel(2)
  hunt(true)
  hunt(true)
  assert.equal(me('partner').quests?.field[1], 2)
  assert.equal(me('leader').quests?.field[1], 2)
  travel(10)
  assert.equal(me('partner').quests?.explored, 2)
  hunt(true)
  hunt(true)
  assert.equal(me('partner').quests?.underground[1], 2)
  const solve = { type: 'quest', op: 'inspect', index: 1, choice: 1 } as const
  act('partner', solve)
  assert.equal(me('partner').quests?.inspected, 2)
  assert.equal(me('leader').quests?.inspected, 0)
  travel(0)
  restore()
  const before = me('partner').credits
  for (const id of ['partner', 'leader'] as const) {
    act(id, { type: 'quest', op: 'register', index: 1 })
    act(id, { type: 'quest', op: 'side', index: 1 })
  }
  assert.equal(me('partner').credits, before + 420)
  assert.equal(me('leader').credits, before)
  assert.equal(me('partner').quests?.registered, 2)
  restore()
  act('partner', { type: 'quest', op: 'register', index: 1 })
  act('partner', { type: 'quest', op: 'side', index: 1 })
  assert.equal(me('partner').credits, before + 420)
})

test('a shared dungeon boss defeat awards both title records and no bystander title', () => {
  const { party, travel, place, hunt, act, me } = session(true)
  party()
  travel(9)
  place('observer', 9)
  hunt(true, true)
  for (const id of ['leader', 'partner'] as const) {
    assert.equal(me(id).quests?.bosses, 1)
    assert.equal(me(id).quests?.underground[0], 1)
    assert.equal(me(id).kills, 0)
  }
  assert.equal(me('observer').quests?.bosses, 0)
})

test('only deliberate attacks on strangers in public PvP fields and dungeons can start combat', () => {
  for (let zone = 0; zone <= 16; zone++) {
    const { travel, act, me, wait } = session()
    travel(zone)
    const hp = me('partner').hp
    act('leader', { type: 'attack', id: 'partner' })
    act('leader', { type: 'skill', index: 0, id: 'partner', pvp: false })
    wait()
    assert.equal(me('partner').hp, hp)
    assert.equal(me('leader').crime, 0)
    act('leader', { type: 'attack', id: 'partner', pvp: true })
    wait()
    const safe = [0, 1, 2, 9, 10].includes(zone)
    assert.equal(me('partner').hp < hp, !safe, 'zone ' + zone)
    assert.equal(me('leader').crime, safe ? 0 : 10, 'zone ' + zone)
    assert.equal(me('leader').bounty, safe ? 0 : 100, 'zone ' + zone)
  }
})

test('accepting an invite cancels pending hostility, and party members cannot PK with skill or attack', () => {
  for (const zone of [4, 8, 11, 16]) {
    const { travel, act, party, wait, me } = session()
    travel(zone)
    const hp = me('partner').hp
    act('leader', { type: 'attack', id: 'partner', pvp: true })
    assert.equal(me('leader').target, 'partner')
    party()
    wait()
    assert.equal(me('leader').target, '')
    act('leader', { type: 'skill', index: 0, id: 'partner', pvp: true })
    act('leader', { type: 'attack', id: 'partner', pvp: true })
    wait(1500)
    assert.equal(me('partner').hp, hp)
    assert.equal(me('leader').crime, 0)
    act('partner', { type: 'social', op: 'leave', group: 'party' })
    act('leader', { type: 'attack', id: 'partner', pvp: true })
    wait()
    assert(me('partner').hp < hp)
  }
})

test('saved boot presets affect server movement, XP and credits and never leak into another party member', () => {
  const { party, act, wait, me, travel, hunt, restore, view } = session(true)
  party()
  assert.equal(me('leader').level, 10)
  act('leader', { type: 'boot', slot: 1, mask: 1 })
  act('leader', { type: 'move', x: 10, z: 4 })
  wait(1000)
  assert(Math.abs(me('leader').x - 8.55) < 0.001)
  act('leader', { type: 'boot', slot: 2, mask: 24 }) // PACK + LOG
  restore()
  assert.deepEqual(me('leader').boot, { slot: 2, presets: [0, 1, 24] })
  travel(1)
  act('leader', { type: 'boot', slot: 0, mask: 0 })
  assert.equal(me('leader').boot?.slot, 2)
  hunt(true)
  assert.equal(me('leader').credits, 201)
  assert.equal(me('leader').xp, 8)
  assert.equal(me('partner').credits, 197)
  assert.equal(me('partner').xp, 7)
  assert(!view('partner').players.some((b) => 'boot' in b))
})

test('a stationary party observer cannot receive free XP, credits, ore, or quest progress', () => {
  const { party, travel, hunt, me } = session()
  party()
  travel(1)
  hunt()
  assert.equal(me('leader').xp, 12)
  assert.equal(me('leader').credits, 208)
  assert.equal(me('partner').xp, 0)
  assert.equal(me('partner').credits, 180)
  assert.equal(me('partner').ore, 1)
  assert.equal(me('partner').kills, 0)
})

test('recent local PvE participation allows a nearby party member to share a second kill, then expires', () => {
  const { party, travel, hunt, me, wait } = session(true)
  party()
  travel(1)
  hunt(true)
  assert.equal(me('partner').kills, 1)
  hunt()
  assert.equal(me('partner').kills, 2)
  assert.equal(me('partner').xp, 14)
  wait(21_000)
  hunt()
  assert.equal(me('leader').kills, 3)
  assert.equal(me('leader').xp, 26)
  assert.equal(me('partner').kills, 2)
  assert.equal(me('partner').xp, 14)
})

test('a player who fought in the garden cannot earn idle quest credit on arrival at the workshop', () => {
  const { party, travel, hunt, me } = session(true)
  party()
  travel(1)
  hunt(true)
  travel(2)
  hunt()
  assert.equal(me('partner').xp, 7)
  assert.equal(me('partner').quests?.field[1] ?? 0, 0)
  assert.equal(me('leader').quests?.field[1], 1)
})

test('regular loot follows first damage rather than killer or connection order, both attackers advance their hunt', () => {
  const { travel, act, view, wait, me } = session(true)
  travel(1)
  const id = view('leader').mobs[0].id
  act('partner', { type: 'attack', id })
  wait()
  const wounded = view('leader').mobs.find((m) => m.id === id)
  assert(wounded && wounded.hp < wounded.maxHp)
  act('leader', { type: 'attack', id })
  wait()
  assert(!view('leader').mobs.some((m) => m.id === id))
  assert.equal(me('leader').xp, 12)
  assert.equal(me('partner').xp, 12)
  assert.equal(me('leader').kills, 1)
  assert.equal(me('partner').kills, 1)
  assert.equal(me('partner').credits, 208)
  assert.equal(me('partner').ore, 2)
  assert.equal(me('leader').credits, 180)
  assert.equal(me('leader').ore, 1)
})

test('unaffiliated boss contributors retain personal drops, including the player who hit second', () => {
  const { travel, hunt, me } = session(true)
  travel(1)
  hunt(true, true)
  for (const id of ['leader', 'partner'] as const) {
    assert.equal(me(id).credits, 420)
    assert.equal(me(id).ore, 5)
    assert.equal(me(id).xp, 60)
    assert.equal(me(id).quests?.bosses, 1)
  }
})

test('opposing guilds in the siege stay hostile while grouped without accruing PK scores', () => {
  const setup = new World()
  for (const id of ['green', 'amber']) setup.join(id, id, 0, 1)
  const snapshot = setup.save()
  for (const p of snapshot.players) {
    gainXp(p.body, 1116)
    p.body.credits = 4_000
  }
  const w = new World(snapshot)
  w.tick(1_000_000)
  for (const id of ['green', 'amber']) {
    w.join(id, id, 0, 1)
    w.act(id, { type: 'social', op: 'create', group: 'guild', name: id })
    w.act(id, { type: 'travel', zone: 17 })
    assert.equal(w.view(id).me.zone, 17)
  }
  w.act('green', { type: 'social', op: 'invite', group: 'party', name: 'amber' })
  w.act('amber', { type: 'social', op: 'accept', id: w.view('amber').social.invites[0].id })
  assert.equal(w.view('green').social.party?.members.length, 2)
  const before = w.view('amber').me.hp
  w.act('green', { type: 'attack', id: 'amber', pvp: true })
  w.tick(1_000_050)
  assert(w.view('amber').me.hp < before)
  assert.equal(w.view('green').me.crime, 0)
  assert.equal(w.view('green').me.bounty, 0)
})

test('LAMP, EARS, TONE and INK alter damage, defense, combat mana and effective healing on the server', () => {
  const combat = (offense: number, defense: number) => {
    const { act, travel, me, wait } = session(true)
    act('leader', { type: 'boot', slot: 0, mask: offense })
    act('partner', { type: 'boot', slot: 0, mask: defense })
    travel(4)
    const hp = me('partner').hp
    act('leader', { type: 'skill', index: 0, id: 'partner', pvp: true })
    wait()
    const damage = hp - me('partner').hp
    const spent = me('leader').mp
    wait(950)
    const regen = me('leader').mp - spent
    wait(1450)
    const injured = me('partner').hp
    act('partner', { type: 'potion' })
    return { damage, regen, healing: me('partner').hp - injured }
  }
  const normal = combat(0, 0)
  assert.equal(normal.regen, 1)
  const caster = combat(68, 0) // LAMP and TONE
  assert(caster.damage > normal.damage)
  assert.equal(caster.regen, 2)
  const defender = combat(0, 34) // EARS and INK
  assert(defender.damage < normal.damage)
  assert(defender.healing > normal.healing)
})
