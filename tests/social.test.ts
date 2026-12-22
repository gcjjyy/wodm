import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Social } from '../server/social'
import { newPlayer, type Player } from '../server/simActors'
import { validSocial, type SocialCmd } from '../shared/social'

const start = Date.UTC(2026, 11, 21, 1)
function setup(count = 8) {
  const players = new Map<string, Player>()
  for (let i = 0; i < count; i++) {
    const p = newPlayer(String(i), '달빛' + i, 0, 0)
    p.body.level = 10
    p.body.credits = 20000
    players.set(String(i), p)
  }
  let social = new Social(),
    now = start
  const act = (i: number, c: SocialCmd) => social.act(String(i), c, players, now)
  const view = (i: number) => social.view(String(i), players, now)
  const hero = (i: number) => players.get(String(i))!
  const guild = (i: number) => act(i, { type: 'social', op: 'create', group: 'guild', name: '기록단' + i })
  const invite = (i: number, j: number, group: 'party' | 'guild' = 'party') =>
    act(i, { type: 'social', op: 'invite', group, name: '달빛' + j })
  const accept = (j: number) => act(j, { type: 'social', op: 'accept', id: view(j).invites[0]?.id ?? 'none' })
  const tick = (seconds = 1) => {
    for (let i = 0; i < seconds; i++) social.tick(players, (now += 1000))
  }
  return {
    act,
    view,
    hero,
    guild,
    invite,
    accept,
    tick,
    sim: () => social,
    restart() {
      social = new Social(JSON.parse(JSON.stringify(social.save())))
    },
    siege(i: number, x: number) {
      Object.assign(hero(i).body, { zone: 17, x, z: 0 })
    },
  }
}

test('only valid social commands can reach authoritative group and bank logic', () => {
  for (const c of [
    null,
    {},
    'x',
    { op: 'invite', group: 'party', name: '달빛' },
    { type: 'social', op: 'role', group: 'guild', id: '1', role: '__proto__' },
    { type: 'social', op: 'invite', group: 'party', name: 'A\nB' },
    { type: 'social', op: 'chat', group: 'party', text: 'x'.repeat(101) },
    { type: 'social', op: 'create', group: 'admin', name: '공격' },
  ])
    assert.equal(validSocial(c), false)
  for (const amount of [-10, 0, Infinity, Math.PI, '100'])
    assert.equal(validSocial({ type: 'social', op: 'deposit', amount }), false)
  assert.equal(validSocial({ type: 'social', op: 'invite', group: 'guild', name: '나침반' }), true)
})

test('party invitations require the named player, expire, and cannot overflow on simultaneous acceptance', () => {
  const { act, view, hero, invite, accept, tick, sim } = setup()
  invite(0, 1)
  const id = view(1).invites[0].id
  act(2, { type: 'social', op: 'accept', id })
  assert.equal(view(2).party, null)
  tick(60)
  act(1, { type: 'social', op: 'accept', id })
  assert.equal(view(1).party, null)
  for (let i = 1; i <= 5; i++) invite(0, i)
  for (let i = 1; i <= 5; i++) accept(i)
  assert.equal(view(0).party?.members.length, 5)
  assert.equal(sim().sameParty('0', '4'), true)
  assert.equal(view(5).party, null)
  act(2, { type: 'social', op: 'chat', group: 'party', text: '늪으로' })
  assert.ok(hero(1).messages.at(-1)?.includes('늪으로'))
  assert.ok(!hero(5).messages.some((m) => m.includes('늪으로')))
  act(0, { type: 'social', op: 'leave', group: 'party' })
  assert.equal(view(1).party?.members.find((m) => m.id === '1')?.role, 'leader')
  assert.ok(!sim().sameParty('0', '1'))
})

test('guild creation cost and name uniqueness, officer permissions, 30-member cap, guild chat and persistence', () => {
  const { act, view, hero, guild, invite, accept, restart, sim } = setup(34)
  hero(0).body.level = 9
  guild(0)
  assert.equal(view(0).guild, null)
  hero(0).body.level = 10
  guild(0)
  assert.equal(hero(0).body.credits, 17000)
  act(31, { type: 'social', op: 'create', group: 'guild', name: '기록단0' })
  assert.equal(view(31).guild, null)
  invite(0, 1, 'guild')
  accept(1)
  invite(1, 2, 'guild')
  assert.equal(view(2).invites.length, 0)
  act(0, { type: 'social', op: 'role', group: 'guild', id: '1', role: 'officer' })
  for (let i = 2; i < 31; i++) {
    invite(1, i, 'guild')
    accept(i)
  }
  assert.equal(view(0).guild?.members.length, 30)
  assert.equal(view(30).guild, null)
  act(1, { type: 'social', op: 'chat', group: 'guild', text: '성채로' })
  assert.ok(hero(29).messages.at(-1)?.includes('성채로'))
  assert.ok(!hero(30).messages.some((m) => m.includes('성채로')))
  restart()
  assert.ok(sim().canSiege('1'))
  act(2, { type: 'social', op: 'kick', group: 'guild', id: '1' })
  assert.ok(sim().canSiege('1'))
  act(0, { type: 'social', op: 'kick', group: 'guild', id: '1' })
  assert.ok(!sim().canSiege('1'))
})

test('guild funds cannot be created or lost through stale approvals or role changes', () => {
  const { act, view, hero, guild, invite, accept, restart } = setup()
  guild(0)
  invite(0, 1, 'guild')
  accept(1)
  act(1, { type: 'social', op: 'deposit', amount: 10000 })
  assert.equal(hero(1).body.credits, 10000)
  act(1, { type: 'social', op: 'withdraw', amount: 2000 })
  assert.equal(view(0).bank?.balance, 10000)
  act(0, { type: 'social', op: 'withdraw', amount: 5000 })
  assert.equal(hero(0).body.credits, 22000)
  act(0, { type: 'social', op: 'withdraw', amount: 2000 })
  const id = view(1).bank!.pending!.id
  act(0, { type: 'social', op: 'approve', id })
  act(1, { type: 'social', op: 'approve', id })
  assert.equal(view(0).bank?.balance, 5000)
  act(0, { type: 'social', op: 'role', group: 'guild', id: '1', role: 'officer' })
  act(1, { type: 'social', op: 'approve', id })
  act(1, { type: 'social', op: 'approve', id })
  restart()
  assert.equal(view(1).bank?.balance, 3000)
  assert.equal(view(1).bank?.ledger.length, 3)
  assert.equal(hero(0).body.credits, 24000)
  assert.equal(view(2).bank, null)
})

test('only living guild members capture in zone 17, ties pause, logs survive restart, and no expulsion during battle', () => {
  const { act, view, hero, guild, invite, accept, tick, restart, siege, sim } = setup()
  guild(0)
  guild(1)
  invite(1, 2, 'guild')
  accept(2)
  assert.equal(sim().foes('0', '1'), true)
  assert.equal(sim().foes('1', '2'), false)
  assert.equal(sim().canSiege('3'), false)
  siege(0, -10)
  siege(1, -10)
  siege(2, 10)
  tick(1)
  tick(5)
  assert.equal(view(0).siege.points[0].owner, null)
  assert.equal(view(0).siege.points[2].owner, view(2).guild?.id)
  act(2, { type: 'social', op: 'leave', group: 'guild' })
  act(1, { type: 'social', op: 'kick', group: 'guild', id: '2' })
  assert.equal(view(2).guild?.id, view(1).guild?.id)
  hero(1).body.hp = 0
  tick(5)
  assert.equal(view(0).siege.points[0].owner, view(0).guild?.id)
  restart()
  assert.equal(view(0).siege.points[2].owner, view(2).guild?.id)
  siege(0, 0)
  tick(170)
  assert.equal(view(0).siege.history.length, 1)
  assert.ok(view(0).siege.history[0].includes('기록단0'))
  restart()
  assert.equal(view(1).siege.history.length, 1)
})

test('lone guild can practice, empty arena has no phantom score after restart', () => {
  const { guild, tick, view, hero, siege, restart } = setup()
  guild(0)
  siege(0, 0)
  tick(11)
  assert.equal(view(0).siege.teams[0].score, 1)
  hero(0).online = false
  restart()
  tick(10)
  assert.equal(view(0).siege.teams[0].score, 1)
  tick(160)
  assert.match(view(1).siege.history[0], /훈련/)
})

test('only contested scoring intervals qualify for weekly standings; no training score carried over', () => {
  const { guild, siege, view, tick, restart } = setup()
  guild(0)
  guild(1)
  siege(0, -10)
  tick(61)
  siege(1, 10)
  tick(35)
  restart()
  tick(85)
  const rows = view(0).ladder!
  assert.equal(rows.length, 2)
  assert.ok(rows.every((r) => r.points === 1 && r.draws === 1 && r.captures === 12))
  restart()
  assert.deepEqual(view(0).ladder, rows)
})
test('weekly ladder ignores brief opponents and excludes one-sided rounds', () => {
  const { guild, siege, tick, view } = setup()
  guild(0)
  guild(1)
  siege(0, 0)
  tick(161)
  siege(1, 10)
  tick(20)
  assert.deepEqual(view(0).ladder, [])
})
test('rally orders are guild-private, authorized, replaceable and short lived', () => {
  const { act, guild, invite, accept, siege, tick, view } = setup()
  guild(0)
  guild(2)
  invite(0, 1, 'guild')
  accept(1)
  siege(0, 0)
  siege(1, 0)
  siege(2, 10)
  tick()
  const order = { type: 'social', op: 'rally', point: 0 } as const
  assert.ok(!validSocial({ ...order, point: 3 }))
  act(1, order)
  assert.ok(!view(0).rally)
  act(0, order)
  act(0, { ...order, point: 1 })
  assert.equal(view(1).rally?.point, 0)
  assert.ok(!view(2).rally)
  tick(5)
  act(0, { ...order, point: 2 })
  assert.equal(view(1).rally?.point, 2)
  tick(20)
  assert.ok(!view(1).rally)
})

test('weekly league winner receives three points; Monday reset uses Korea time', () => {
  const { guild, siege, invite, accept, view, tick, sim } = setup()
  guild(0)
  guild(1)
  invite(0, 2, 'guild')
  accept(2)
  siege(0, -10)
  siege(2, 0)
  siege(1, 10)
  tick(181)
  const rows = view(0).ladder!
  assert.equal(rows[0].points, 3)
  assert.equal(rows[1].points, 0)
  const monday = Date.UTC(2026, 11, 27, 20)
  const players = new Map<string, Player>()
  assert.equal(sim().view('0', players, monday - 1).ladder?.length, 2)
  sim().tick(players, monday)
  assert.equal(sim().view('0', players, monday).ladder?.length, 0)
})
test('party location pins enforce current zone, terrain, membership, cooldown and expiration', () => {
  const { act, invite, accept, view, tick } = setup(3)
  const pin = { type: 'social', op: 'meetup', zone: 0, x: 6, z: 1 } as const
  assert.ok(!validSocial({ ...pin, x: Infinity }))
  assert.ok(!validSocial({ ...pin, zone: 17 }))
  act(0, pin)
  assert.equal(view(0).meetup, undefined)
  invite(0, 1)
  accept(1)
  act(0, { ...pin, zone: 1 })
  act(0, { ...pin, x: 8, z: -2 })
  assert.equal(view(1).meetup, undefined)
  act(0, pin)
  assert.equal(view(1).meetup?.x, 6)
  assert.equal(view(2).meetup, undefined)
  act(1, { ...pin, x: 4 })
  assert.equal(view(0).meetup?.x, 6)
  tick(5)
  act(1, { ...pin, x: 4 })
  assert.equal(view(0).meetup?.x, 4)
  act(1, { type: 'social', op: 'leave', group: 'party' })
  assert.equal(view(1).meetup, undefined)
  tick(60)
  assert.equal(view(0).meetup, undefined)
})
