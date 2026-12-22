import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Social } from '../server/social'
import { World } from '../server/world'
import { newPlayer, type Player } from '../server/simActors'
import type { SocialCmd } from '../shared/social'

const saturday = Date.UTC(2026, 11, 26, 12)
const week = 7 * 86_400_000
function fixture(sizes = [1, 1], offset = 0) {
  let social = new Social()
  let now = saturday + offset * 1000
  const players = new Map<string, Player>()
  const act = (id: string, c: SocialCmd) => social.act(id, c, players, now)
  const view = (id = '00') => social.view(id, players, now)
  const field = (id = '00') => view(id).siege
  const guild = (id: string) => view(id).guild!.id
  function move(id: string, x: number, z = 0) {
    Object.assign(players.get(id)!.body, { x, z, zone: 17 })
  }
  for (const [team, size] of sizes.entries()) {
    const leader = team + '0'
    for (let i = 0; i < size; i++) {
      const id = team + String(i)
      const p = newPlayer(id, '대원' + id, 0, 0)
      p.body.credits = 8000
      p.body.level = 12
      players.set(id, p)
      if (!i) act(id, { type: 'social', op: 'create', group: 'guild', name: '길드' + team })
      else {
        act(leader, { type: 'social', op: 'invite', group: 'guild', name: p.body.name })
        act(id, { type: 'social', op: 'accept', id: view(id).invites[0].id })
      }
      move(id, 0, 16)
    }
  }
  const tick = (dt = 1) => {
    now += dt * 1000
    social.tick(players, now)
  }
  const at = (secs: number) => tick((saturday - now) / 1000 + secs)
  const wait = (secs: number) => {
    for (let i = 0; i < secs; i++) tick()
  }
  const restart = () => {
    social = new Social(JSON.parse(JSON.stringify(social.save())))
  }
  tick(0)
  return { players, move, field, guild, sim: () => social, at, tick, wait, restart }
}

test('Saturday KST registration suspends quick scoring until 21:40 then resumes practice', () => {
  const { at, field, guild, sim } = fixture([1, 1], -901)
  assert.equal(field().formal, undefined)
  assert.equal(field().teams.length, 2)
  at(-900)
  assert.equal(field().formal?.stage, 'ready')
  assert.equal(sim().siegeFoes('00', '10'), false)
  at(0)
  assert.equal(sim().siegeFoes('00', '10'), true)
  assert.equal(field().formal?.stage, 'fuses')
  assert.equal(field().formal?.until, saturday + 600_000)
  assert.equal(field().end, saturday + 2400_000)
  assert.equal(field('10').formal?.side, guild('10'))
  at(600)
  assert.equal(field().formal?.stage, 'towers')
  assert.equal(field().formal?.gate, true)
  at(1800)
  assert.equal(field().formal?.stage, 'record')
  at(2400)
  assert.equal(field().formal, undefined)
  assert.equal(field().holder?.id, guild('00'))
  assert.match(field().history[0], /수비 승리/)
  at(2431)
  assert.equal(field().end, saturday + 2611_000)
})

test('challengers hold two fuses 30s to open early and receive only one supply', () => {
  const { move, wait, field, players, at } = fixture([1, 2])
  move('10', -10)
  move('11', 10)
  const p = players.get('10')!
  p.body.hp = 10
  wait(10)
  wait(29)
  assert.equal(field().formal?.gate, false)
  assert.equal(field().formal?.held, 29)
  wait(1)
  assert.equal(field().formal?.gate, true)
  assert.ok(p.body.hp > 10)
  p.body.hp = 10
  wait(1)
  assert.equal(p.body.hp, 10)
  at(600)
  assert.ok(field().points.every((p) => !p.owner))
})

test('at 6m ties pause tower capture, dead fighters respawn in a wave and no one writes with one tower', () => {
  const { move, wait, field, players, at, guild } = fixture()
  at(600)
  move('10', -10, 6)
  wait(4)
  move('00', -10)
  wait(3)
  assert.ok(field().points[0].contested)
  assert.equal(field().points[0].progress, 4)
  const p = players.get('00')!
  p.body.hp = 0
  wait(6)
  assert.equal(field().points[0].owner, guild('10'))
  assert.equal(p.body.hp, 0)
  wait(7)
  assert.equal(p.body.hp, p.body.maxHp)
  assert.ok(Math.abs(p.body.z) > 6)
  move('10', 0)
  at(1800)
  wait(20)
  assert.equal(field().points[1].owner, null)
})

test('only an uninterrupted writer at center with both towers completes after 12s; last record persists', () => {
  const { move, wait, tick, field, at, guild, restart, sim } = fixture([1, 2])
  at(600)
  move('10', -10)
  move('11', 10)
  wait(10)
  move('10', 0)
  at(1800)
  wait(11)
  assert.equal(field().points[1].progress, 11)
  sim().damage('10')
  assert.equal(field().points[1].progress, 0)
  tick(0)
  wait(11)
  assert.equal(field().points[1].owner, null)
  wait(1)
  assert.equal(field().points[1].owner, guild('10'))
  restart()
  assert.equal(field().points[1].owner, guild('10'))
  at(2400)
  restart()
  assert.equal(field().holder?.id, guild('10'))
  assert.match(field().history[0], /길드1/)
  at(week / 1000)
  assert.equal(field().formal?.sides[0].id, guild('10'))
})

test('leaving center, losing towers, disconnects and downtime interrupt writing; unfinished final second loses', () => {
  const { move, wait, tick, field, at, guild, restart, players } = fixture([1, 2])
  at(600)
  move('10', -10)
  move('11', 10)
  wait(10)
  move('10', 0)
  move('11', 0, 16)
  at(1800)
  wait(8)
  move('10', 4)
  tick()
  assert.equal(field().points[1].progress, 0)
  move('10', 0)
  move('00', 10)
  wait(11)
  assert.equal(field().points[1].progress, 0)
  move('00', 0, 16)
  move('11', 10)
  wait(10)
  wait(5)
  players.get('10')!.online = false
  tick()
  assert.equal(field().points[1].progress, 0)
  players.get('10')!.online = true
  wait(6)
  restart()
  at(2389)
  assert.equal(field().points[1].progress, 0)
  wait(10)
  assert.equal(field().points[1].owner, null)
  at(2400)
  restart()
  at(2401)
  assert.equal(field().history.length, 1)
  assert.equal(field().holder?.id, guild('00'))
})

test('max two guilds and twenty active per side, with 60s grace for replacements', () => {
  const { field, sim, players, wait } = fixture([21, 1, 1, 1, 1])
  assert.equal(field().formal?.sides.length, 2)
  for (const side of field().formal!.sides) {
    assert.ok(side.guilds.length <= 2)
    assert.ok(side.active <= 20)
  }
  assert.equal(field('40').formal?.side, null)
  assert.equal(sim().siegeFoes('40', '00'), false)
  assert.equal(sim().siegeFoes('020', '10'), false)
  assert.equal(sim().siegeFoes('00', '10'), true)
  players.get('00')!.online = false
  wait(60)
  assert.equal(sim().siegeFoes('020', '10'), false)
  wait(1)
  assert.equal(sim().siegeFoes('020', '10'), true)
})

test('training only when a single guild arrives and no automatic crown for an empty arena', () => {
  for (const sizes of [[1], []]) {
    const { field, at } = fixture(sizes)
    at(2400)
    assert.equal(field().holder, undefined)
    if (sizes.length) assert.match(field().history[0], /훈련/)
  }
})

test('the last completed record wins after a counter-capture, even if an earlier writer rejoins', () => {
  const { move, wait, tick, field, at, guild, restart, sim } = fixture([2, 2])
  at(600)
  move('10', -10)
  move('11', 10)
  wait(10)
  move('11', 0)
  move('10', 0, 16)
  at(1800)
  wait(12)
  assert.equal(field().points[1].owner, guild('10'))
  move('00', -10)
  move('01', 10)
  wait(10)
  move('00', 0)
  tick()
  wait(7)
  sim().damage('01')
  assert.equal(field().points[1].progress, 7)
  restart()
  assert.equal(field().points[1].owner, guild('10'))
  assert.equal(field().points[1].progress, 0)
  tick()
  wait(12)
  assert.equal(field().points[1].owner, guild('00'))
  restart()
  at(2400)
  assert.equal(field().holder?.id, guild('00'))
})

test('registered allies cannot attack one another, and excess observers never contribute to objectives', () => {
  const { field, sim, move, wait, at } = fixture([1, 1, 1, 1, 1])
  assert.equal(field('20').formal?.side, field('00').formal?.side)
  assert.equal(sim().siegeFoes('00', '20'), false)
  assert.equal(sim().siegeFoes('20', '10'), true)
  assert.equal(sim().siegeFoes('30', '10'), false)
  at(600)
  move('40', -10)
  wait(15)
  assert.equal(field().points[0].owner, null)
})

test('no result from pregame alone; a completed formal result outlives quick matches and titles expire after seven days', () => {
  const { field, at, wait } = fixture([1, 1], -900)
  at(2400)
  assert.equal(field().holder, undefined)
  at(week / 1000)
  at(week / 1000 + 2400)
  wait(2000)
  assert.ok(field().honors?.[0].includes('수비 승리'))
  assert.ok(field().holder)
  at((2 * week) / 1000 + 2401)
  assert.equal(field().holder, undefined)
})

test('combat in the live world interrupts formal writing without PK, and allies stay protected', () => {
  const ids = ['blue', 'gold', 'mint']
  const w = new World()
  for (const id of ids) w.join(id, id, 0, 0)
  const data = w.save()
  for (const actor of data.players) {
    Object.assign(actor.body, { level: 10, credits: 4000, zone: 17, x: 0, z: 0 })
  }
  const world = new World(data)
  let now = saturday + 600_000
  for (const id of ids) {
    world.join(id, id, 0, 0)
    world.act(id, { type: 'social', op: 'create', group: 'guild', name: id })
  }
  world.tick(now)
  const wait = (n: number) => {
    for (let i = 0; i < n * 20; i++) world.tick((now += 50))
  }
  const view = () => world.view('gold')
  for (const x of [-10, 10, 0]) {
    world.act('gold', { type: 'move', x, z: 0 })
    wait(16)
  }
  world.tick((now = saturday + 1800_000))
  wait(5)
  assert.equal(view().social.siege.points[1].progress, 5)
  const ally = world.view('mint').me.hp
  world.act('blue', { type: 'attack', id: 'mint', pvp: true })
  wait(1)
  assert.equal(world.view('mint').me.hp, ally)
  const before = view().me.hp
  world.act('blue', { type: 'attack', id: 'gold', pvp: true })
  world.tick((now += 50))
  assert.ok(view().me.hp < before)
  assert.equal(view().social.siege.points[1].progress, 0)
  assert.equal(world.view('blue').me.crime, 0)
})

test('formal rally is limited to active commanders and open objectives', () => {
  const { sim, players, at } = fixture([2, 1], -100)
  const order = (point: number, sec: number) =>
    sim().act('00', { type: 'social', op: 'rally', point }, players, saturday + sec * 1000)
  const visible = (id: string, sec: number) => sim().view(id, players, saturday + sec * 1000).rally?.point
  order(0, -100)
  assert.equal(visible('01', -100), undefined)
  at(0)
  order(1, 0)
  assert.equal(visible('01', 0), 1)
  assert.equal(visible('10', 0), undefined)
  at(600)
  order(1, 600)
  assert.equal(visible('01', 600), undefined)
  order(2, 600)
  assert.equal(visible('01', 600), 2)
})
