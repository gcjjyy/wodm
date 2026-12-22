import { Scene } from 'three'
import { socialLayer } from '../src/socialLayer'
import { World } from '../server/world'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Social } from '../server/social'
import { newPlayer } from '../server/simActors'
import { validSocial, type SocialCmd } from '../shared/social'
const sat = Date.UTC(2026, 11, 26, 12)
function setup(n = 4) {
  let s = new Social(),
    now = sat - 2 * 86400000
  const players = new Map(
    Array.from({ length: n }, (_, i) => {
      const p = newPlayer('p' + i, '대원' + i, 0, 1)
      Object.assign(p.body, { credits: 8000, level: 15, exhibit: true })
      return [p.body.id, p]
    }),
  )
  const view = (i = 0) => s.view('p' + i, players, now),
    p = (i: number) => players.get('p' + i)!
  const act = (i: number, c: any) => s.act('p' + i, { type: 'social', ...c } as SocialCmd, players, now)
  const run = (i: number, action: string, args = {}) => act(i, { op: 'community', action, ...args })
  const create = (i: number, group = 'guild') => act(i, { op: 'create', group, name: '길드' + i })
  const invite = (i: number, j: number, group = 'guild') => {
    act(i, { op: 'invite', name: p(j).body.name, group })
    act(j, { op: 'accept', id: view(j).invites[0].id })
  }
  const tick = (at = now) => {
    now = at
    s.tick(players, now)
  }
  const advance = (n = 1) => {
    for (let i = 0; i < n; i++) tick(now + 1000)
  }
  const restart = () => {
    s = new Social(JSON.parse(JSON.stringify(s.save())))
  }
  return { sim: () => s, now: () => now, p, players, view, act, run, create, invite, tick, advance, restart }
}

test('weekly credit is per account across characters and capped separately; leaders are chosen by rank', () => {
  const { create, p, sim, now, view, tick, restart } = setup()
  for (let i = 0; i < 4; i++) {
    create(i)
    p(i).body.zone = 17
  }
  sim().owner('p2', 'one')
  sim().owner('p3', 'one')
  for (let i = 0; i < 6; i++) sim().contribute('p2', 'delivery', now())
  sim().contribute('p3', 'delivery', now())
  sim().contribute('p2', 'donation', now())
  assert.deepEqual(view().community.ranking[0].totals, [3, 0, 1])
  restart()
  tick(sat)
  assert.equal(view().siege.formal?.sides[1].id, view(2).guild!.id)
  tick(sat + 3 * 86400000)
  assert.equal(view().community.ranking.length, 0)
})
test('mercenaries acquire live challengers and block outsiders during absent defense', () => {
  const { create, sim, p, tick, now, view } = setup()
  create(0)
  sim().contribute('p0', 'delivery', now())
  Object.assign(p(0).body, { zone: 17, x: 0, z: 0 })
  tick(sat)
  assert.equal(view().siege.formal?.mercenary, true)
  const guards = sim().guards()
  assert.ok(guards.some((g) => g.threat.has('p0')))
  assert.ok(sim().guard('p0', guards[0].body.id))
  assert.equal(sim().guard('p1', guards[0].body.id), undefined)
})
test('gate blocks even a dash, west sluice and east one-way drop are real alternatives', () => {
  const { tick, sim } = setup()
  tick(sat)
  const body = { x: 0, z: -12 }
  sim().gate(body, { x: 0, z: 0 })
  assert.ok(body.z > -7)
  const drain = { x: -16, z: -10 }
  sim().gate(drain, { x: -16, z: 0 })
  assert.equal(drain.z, -10)
  const drop = { x: 16, z: 0 }
  sim().gate(drop, { x: 16, z: -12 })
  assert.equal(drop.z, 0)
  tick(sat + 600000)
  const opened = { x: 0, z: -12 }
  sim().gate(opened, { x: 0, z: 0 })
  assert.equal(opened.z, -12)
})
test('sale fraction carries over and only reigning leadership spends restricted public funds', () => {
  const { create, sim, p, tick, view, run, restart, now } = setup()
  create(0)
  create(1)
  p(0).body.zone = p(1).body.zone = 17
  tick(sat)
  tick(sat + 2400000)
  sim().levy(19999)
  sim().levy(1)
  assert.equal(view().publicWorks.balance, 200)
  run(1, 'repair')
  assert.equal(view().publicWorks.balance, 200)
  run(0, 'repair')
  assert.ok(sim().freeRepair(now()))
  const balance = view().publicWorks.balance
  run(0, 'repair')
  assert.equal(view().publicWorks.balance, balance)
  restart()
  assert.ok(sim().freeRepair(now()))
  tick(now() + 3600000)
  assert.equal(sim().freeRepair(now()), false)
})
test('war requires confirmation, locked rosters survive guild changes, captures score and end on time', () => {
  const { create, invite, p, sim, tick, advance, view, run, restart, now, act } = setup()
  create(0)
  create(1)
  invite(0, 2)
  run(0, 'war', { id: view(1).guild!.id })
  const id = view(1).community.requests[0].id
  run(2, 'yes', { id })
  assert.equal(view().community.war, undefined)
  run(1, 'yes', { id })
  assert.equal(sim().warFoes('p0', 'p1', 3, now()), false)
  act(2, { op: 'leave', group: 'guild' })
  invite(0, 3)
  restart()
  Object.assign(p(2).body, { zone: 3, x: -10, z: 0 })
  tick(now() + 900000)
  assert.equal(sim().warFoes('p2', 'p1', 3, now()), true)
  assert.equal(sim().warFoes('p2', 'p1', 1, now()), false)
  assert.equal(sim().warFoes('p3', 'p1', 3, now()), false)
  advance(10)
  assert.equal(view().community.war!.scores[0], 1)
  tick(now() + 3600000)
  assert.equal(sim().warFoes('p2', 'p1', 3, now()), false)
  assert.ok(view().community.results.length)
})
test('alliance can chat but never inherits war; raids share markers and loot', () => {
  const { create, invite, p, players, sim, run, view, advance } = setup()
  create(0)
  create(1)
  run(0, 'alliance', { id: view(1).guild!.id })
  run(1, 'yes', { id: view(1).community.requests[0].id })
  run(0, 'diplomacy', { text: '안녕' })
  assert.ok(p(1).messages.at(-1)?.includes('안녕'))
  assert.ok(!p(2).messages.at(-1)?.includes('안녕'))
  create(0, 'party')
  create(1, 'party')
  invite(0, 2, 'party')
  invite(1, 3, 'party')
  run(0, 'raid', { name: '대원1' })
  run(1, 'yes', { id: view(1).community.requests[0].id })
  assert.ok(sim().sameRaid('p2', 'p3'))
  run(0, 'mark')
  assert.equal(view(3).community.mark?.zone, 0)
  run(0, 'rotate')
  const members = [...players.values()]
  assert.equal(sim().nextLoot('p0', members), 'p0')
  assert.equal(sim().nextLoot('p0', members), 'p2')
  advance(31)
  assert.equal(view(3).community.mark, undefined)
})
test('hall tours use registered exhibits, recommendation is once per account weekly', () => {
  const { create, run, sim, view, tick, advance } = setup()
  create(0)
  const id = view().guild!.id
  sim().owner('p1', 'x')
  sim().owner('p2', 'x')
  run(0, 'display', { index: 2 })
  run(0, 'display', { index: 0 })
  run(1, 'tour', { id })
  assert.deepEqual(view(1).community.tour?.exhibits, [0])
  run(1, 'like', { id })
  run(2, 'tour', { id })
  run(2, 'like', { id })
  assert.equal(view().community.halls[0].likes, 1)
  advance(181)
  assert.equal(view(1).community.tour, undefined)
  tick(sat + 3 * 86400000)
  assert.equal(view().community.featured?.id, id)
  assert.equal(validSocial({ type: 'social', op: 'community', action: 'display', index: -1 }), false)
})

test('inner supply and forward respawn are limited to active soldiers and supply cooldown survives restart', () => {
  const { create, tick, advance, p, run, restart, view } = setup()
  create(0)
  create(1)
  Object.assign(p(0).body, { zone: 17, x: 0, z: -12, hp: 10 })
  Object.assign(p(1).body, { zone: 17, x: 0, z: 13 })
  tick(sat)
  assert.ok(p(0).body.hp > 10)
  p(0).body.hp = 10
  restart()
  advance(10)
  assert.equal(p(0).body.hp, 10)
  advance(50)
  assert.ok(p(0).body.hp > 10)
  tick(sat + 600000)
  Object.assign(p(0).body, { x: -10, z: 0 })
  advance(10)
  run(0, 'forward')
  assert.ok(view().siege.formal?.forward?.length)
  p(0).body.hp = 0
  advance(10)
  assert.equal(p(0).body.z, -8)
})

test('commanders choose a crest and 72 hour dissolution cannot burn treasury or lose recent-party evidence', () => {
  const { create, invite, tick, now, run, view, act, sim } = setup()
  create(0)
  invite(0, 1)
  run(1, 'crest', { index: 2 })
  assert.notEqual(view().community.halls[0].crest, 2)
  run(0, 'crest', { index: 3 })
  assert.equal(view().community.halls[0].crest, 3)
  act(1, { op: 'deposit', amount: 20 })
  run(0, 'disband')
  tick(now() + 72 * 3600000)
  assert.ok(view().guild)
  act(0, { op: 'withdraw', amount: 20 })
  tick(now() + 1000)
  assert.equal(view().guild, null)
  assert.ok(sim().recent('p0', 'p1', now()))
  tick(now() + 7 * 86400000)
  assert.equal(sim().recent('p0', 'p1', now()), false)
})

test('mercenary presence pauses tower capture until a sentry is defeated', () => {
  const { create, p, sim, view, now, tick, advance } = setup()
  create(0)
  sim().contribute('p0', 'donation', now())
  Object.assign(p(0).body, { zone: 17, x: -10, z: 0 })
  tick(sat + 600000)
  advance(10)
  assert.equal(view().siege.points[0].contested, true)
  sim().guards()[0].body.hp = 0
  advance(10)
  assert.equal(view().siege.points[0].owner, view().guild?.id)
})

test('World registers real contributions, mercenary pursuit deals damage, death yields no loot and respawn survives restart', () => {
  const base = new World()
  base.tick(sat - 60000)
  base.join('p', '수호자', 0, 1)
  const data = base.save()
  Object.assign(data.players[0].body, {
    level: 50,
    maxHp: 4000,
    hp: 4000,
    exhibit: true,
    ore: 10,
    credits: 5000,
  })
  let w = new World(data)
  w.join('p', '수호자', 0, 1)
  let time = sat - 50000
  const view = () => w.view('p')
  const advance = (seconds: number) => {
    for (let i = 0; i < seconds * 20; i++) w.tick((time += 50))
  }
  w.tick(time)
  w.act('p', { type: 'social', group: 'guild', op: 'create', name: '성주후보' })
  w.act('p', { type: 'vote', rev: view().ballot.rev, index: 0 })
  assert.deepEqual(view().social.community.ranking[0].totals, [0, 0, 1])
  w.act('p', { type: 'travel', zone: 17 })
  w.tick((time = sat))
  assert.ok(view().mobs.some((m) => m.id === 'guard-1'))
  advance(6)
  assert.ok(view().me.hp < 4000)
  const before = view().me.credits
  w.act('p', { type: 'attack', id: 'guard-1' })
  advance(8)
  assert.ok(!view().mobs.some((m) => m.id === 'guard-1'))
  assert.equal(view().me.credits, before)
  w = new World(JSON.parse(JSON.stringify(w.save())))
  w.join('p', '수호자', 0, 1)
  advance(22)
  assert.ok(view().mobs.some((m) => m.id === 'guard-1'))
})

test('the gate world layer follows authoritative state without rebuilding meshes and is disposed cleanly', () => {
  const scene = new Scene(),
    layer = socialLayer(scene)
  const base = new World()
  base.tick(sat - 1000)
  base.join('p', '수호자', 0, 1)
  const v = base.view('p')
  v.me.zone = 17
  base.tick(sat)
  v.social = base.view('p').social
  layer.sync(v)
  const count = () => {
    let total = 0
    scene.traverseVisible(() => total++)
    return total
  }
  const initial = count()
  assert.ok(initial > 25)
  layer.sync(v)
  assert.equal(count(), initial)
  base.tick(sat + 600000)
  v.social = base.view('p').social
  layer.sync(v)
  assert.ok(count() < initial)
  layer.dispose()
  assert.equal(scene.children.length, 0)
})
