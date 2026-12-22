import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calendar, validSeason, stations, type SeasonCmd } from '../shared/season'
import { Seasons } from '../server/season'
import { newPlayer } from '../server/simActors'
import { Social } from '../server/social'
const fri = Date.UTC(2026, 11, 25, 11),
  wed = Date.UTC(2026, 11, 23, 5)
function setup(now = fri) {
  const p = newPlayer('a', '중앙역', 0, 1),
    q = newPlayer('b', '종점', 0, 1)
  const players = new Map([
    ['a', p],
    ['b', q],
  ])
  const social = new Social()
  const seasons = new Seasons()
  for (const a of [p, q]) seasons.join(a, now, a.body.id)
  const act = (c: Omit<SeasonCmd, 'type'> | Record<string, unknown>, at = now) =>
    seasons.act(p, { type: 'season', ...c } as SeasonCmd, players, at, social)
  const move = (zone: number, index: number) =>
    Object.assign(p.body, { zone, x: stations[index].x, z: stations[index].z })
  return { p, q, players, social, seasons, act, move, s: () => p.body.season! }
}
test('KST windows include start, exclude end, and daily tokens bank up to three', () => {
  assert(!calendar(fri - 1).night)
  assert(calendar(fri).night)
  assert(!calendar(fri + 10800000).night)
  assert(calendar(wed).eclipse)
  assert(calendar(wed + 8 * 3600000).eclipse)
  assert(!calendar(wed + 3600000).eclipse)
  const reset = Date.UTC(2026, 11, 21, 20)
  const { s, seasons, players } = setup(reset - 1)
  assert.equal(s().tickets, 1)
  seasons.tick(players, reset)
  assert.equal(s().tickets, 2)
  seasons.tick(players, reset + 10 * 86400000)
  assert.equal(s().tickets, 3)
})
test('daily survey validates range and distinct zones before one personal turn-in', () => {
  const { s, act, move } = setup()
  act({ op: 'choose', index: 0 })
  act({ op: 'survey' })
  assert.equal(s().progress, 0)
  move(1, 0)
  act({ op: 'survey' })
  act({ op: 'survey' })
  assert.equal(s().progress, 1)
  move(2, 0)
  act({ op: 'survey' })
  act({ op: 'claim' })
  assert.equal(s().boxes, 0)
  move(0, 0)
  act({ op: 'claim' })
  act({ op: 'claim' })
  assert.equal(s().boxes, 1)
  assert.equal(s().tickets, 0)
})
test('gathering cooldown, companion, rescue dummies and return sheet survive restart', () => {
  const { p, act, move, s, seasons } = setup()
  move(1, 0)
  act({ op: 'gather' })
  const due = s().regrow[0]
  assert.equal(due, fri + 300000)
  act({ op: 'gather' }, fri + 100)
  assert.equal(s().regrow[0], due)
  act({ op: 'record' })
  assert.equal(s().sounds, 0)
  act({ op: 'wind' })
  act({ op: 'record' })
  assert.equal(s().sounds, 1)
  act({ op: 'choose', index: 2 })
  move(1, 1)
  act({ op: 'dummy', index: 0 })
  act({ op: 'dummy', index: 0 })
  assert.equal(s().progress, 1)
  move(1, 2)
  act({ op: 'dummy', index: 1 })
  assert.equal(s().progress, 2)
  seasons.leave(p, fri)
  const reboot = new Seasons(seasons.save())
  reboot.join(p, fri + 14 * 86400000, 'a')
  assert.equal(s().away, 14)
})
test('anomaly requires two unique switches, locks bonus to one and emits one reinforcement on failure', () => {
  const now = wed + 3600000
  const { seasons, act, move, p, s, players } = setup(now)
  const z = calendar(now).zone
  move(z, 1)
  act({ op: 'switch', index: 0 })
  act({ op: 'switch', index: 0 })
  assert.equal(seasons.view(p, now).switches, 1)
  move(z, 2)
  act({ op: 'switch', index: 1 })
  move(z, 0)
  act({ op: 'hidden' })
  act({ op: 'hidden' })
  assert.equal(s().pigment, 1)
  const next = now + 10800000 + 300000
  assert.equal(seasons.tick(players, next), calendar(next).zone)
  assert.equal(seasons.tick(players, next + 1000), 0)
})
test('eclipse needs three regions on one beat and cannot mint repeat prizes', () => {
  const { act, move, s } = setup(wed)
  for (const zone of [1, 2, 4]) {
    move(zone, 0)
    act({ op: 'clock', index: calendar(wed).beat })
  }
  assert(s().sky)
  const reputation = s().rep
  act({ op: 'clock', index: calendar(wed).beat })
  assert.equal(s().rep, reputation)
})
test('postcards require actual guild membership, valid input and recorded sounds', () => {
  const { p, q, social, players, move, act } = setup()
  const post = { op: 'send', to: 'b', index: 0, choice: 1 }
  act({ op: 'wind' })
  move(1, 0)
  act({ op: 'record' })
  act(post)
  assert.equal(q.body.season!.inbox.length, 0)
  p.body.level = 10
  p.body.credits = 5000
  social.act('a', { type: 'social', op: 'create', group: 'guild', name: '밤길' }, players, fri)
  social.act('a', { type: 'social', op: 'invite', group: 'guild', name: q.body.name }, players, fri)
  social.act(
    'b',
    { type: 'social', op: 'accept', id: social.view('b', players, fri).invites[0].id },
    players,
    fri,
  )
  act(post)
  act(post)
  assert.equal(q.body.season!.inbox.length, 1)
  assert(!validSeason({ type: 'season', ...post, index: -1 }))
  assert(!validSeason({ type: 'season', op: 'choose', index: 1.5 }))
})
test('night market votes, demonstrations and returned letters are gated, repeat-safe and cooperative', () => {
  const { social, players, seasons, p, q, s, act } = setup()
  p.body.ore = 6
  act({ op: 'order' }, fri - 1000)
  assert.equal(p.body.ore, 6)
  act({ op: 'order' })
  act({ op: 'order' })
  assert.equal(p.body.ore, 4)
  act({ op: 'dye', index: 2 })
  act({ op: 'dye', index: 2 })
  assert.equal(s().pigment, 1)
  act({ op: 'vote', index: 1 })
  act({ op: 'vote', index: 2 })
  assert.deepEqual(seasons.view(p, fri).votes, [0, 1, 0])
  social.act('a', { type: 'social', op: 'invite', group: 'party', name: q.body.name }, players, fri)
  social.act(
    'b',
    { type: 'social', op: 'accept', id: social.view('b', players, fri).invites[0].id },
    players,
    fri,
  )
  act({ op: 'start' })
  const board = seasons.view(p, fri).letter!
  assert(board)
  const restored = new Seasons(JSON.parse(JSON.stringify(seasons.save())))
  assert.equal(restored.view(q, fri).letter?.file, board.file)
  const line = (index: number, choice: number) => act({ op: 'letter', index, choice })
  line(3, 0)
  assert(!s().mailbox)
  line(0, board.file)
  seasons.act(
    q,
    { type: 'season', op: 'letter', index: 1, choice: (board.file + 1) % 3 },
    players,
    fri,
    social,
  )
  line(2, 1)
  line(3, 0)
  line(3, 0)
  assert(s().mailbox && q.body.season?.mailbox)
  assert.equal(s().paper, 0)
  assert.equal(restored.view(q, fri + 480000).letter, undefined)
})
test('five failed field rolls guarantee a bound fragment and every boss adds a rubbing', async () => {
  const { population } = await import('../server/simActors')
  const m = population().filter((x) => x.zone === 1)
  const { p, move } = setup()
  const seasons = new Seasons(undefined, () => 0.99)
  move(1, 0)
  for (let i = 0; i < 4; i++) seasons.kill(p, m[0], fri)
  assert.equal(p.body.season!.fragments[0], 0)
  seasons.kill(p, m[0], fri)
  assert.equal(p.body.season!.fragments[0], 1)
  seasons.kill(p, m.at(-1)!, fri)
  assert.equal(p.body.season!.rubbings, 1)
})
test('3D survey stations, companion and eclipse light leave no geometry after disposal', async () => {
  const { seasonLayer } = await import('../src/seasonLayer')
  const { Scene } = await import('three')
  const { World } = await import('../server/world')
  const w = new World()
  w.tick(fri)
  w.join('a', '지도사', 0, 1)
  w.act('a', { type: 'travel', zone: 1 })
  w.act('a', { type: 'season', op: 'wind' })
  const scene = new Scene(),
    layer = seasonLayer(scene)
  layer.sync(w.view('a'))
  const g = scene.children[0]
  assert(g.children.length === 2 && g.children[0].visible)
  assert(g.children[1].children.length > 0)
  w.act('a', { type: 'travel', zone: 0 })
  layer.sync(w.view('a'))
  assert.equal(g.children[1].children.length, 0)
  layer.dispose()
  assert.equal(scene.children.length, 0)
})
test('the fourth-week late entry boost belongs to the account; a second hero cannot restart eligibility', () => {
  const { p, seasons } = setup()
  const later = fri + 21 * 86400000
  const fresh = newPlayer('fresh', '새친구', 0, 1)
  const alt = newPlayer('alt', '다른이', 0, 1)
  seasons.join(fresh, later, 'fresh')
  seasons.join(alt, later, p.body.id)
  assert(fresh.body.season?.late)
  assert.equal(alt.body.season?.late, false)
})
test('seasonal competition resets and preserves permanent collectibles, archived rescuer requires consent', () => {
  const { seasons, players, s, p, act, move } = setup()
  move(1, 0)
  act({ op: 'wind' })
  act({ op: 'record' })
  seasons.rescue(p, 'b', fri)
  assert.equal(seasons.view(p, fri).helpers.length, 0)
  act({ op: 'consent' })
  seasons.rescue(p, 'b', fri)
  assert.equal(s().rescued, 1)
  const next = fri + 84 * 86400000
  seasons.tick(players, next)
  assert.equal(s().rescued, 0)
  assert.equal(s().sounds, 1)
  assert.equal(seasons.view(p, next).records.length, 1)
})
