import { stage } from './stage'
import { World } from '../server/world'
import { gainXp, newPlayer } from '../server/simActors'
import { zones } from '../shared/catalog'
import { validCommand } from '../server/accounts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
test('upgrade of previous world creates missing populations and retains saves, prevents remote PK', () => {
  const w = new World()
  w.tick(50000)
  w.join('p', '주인', 0, 0)
  w.join('f', '친구', 0, 0)
  w.act('p', { type: 'enhance' })
  const saved = w.save()
  saved.mobs = saved.mobs.filter((m) => m.zone <= 3)
  const next = new World(saved)
  next.tick(51000)
  next.join('p', '주인', 0, 0)
  next.join('f', '친구', 0, 0)
  assert.equal(zones.length, 19)
  for (let z = 1; z <= 16; z++) {
    assert.ok(!validCommand({ type: 'travel', zone: z }))
    stage(next, 'p', z)
    const view = next.view('p')
    assert.equal(view.me.zone, z)
    assert.equal(view.me.plus, 1)
    assert.ok(view.mobs.some((m) => m.boss))
    next.act('p', { type: 'attack', id: 'f', pvp: true })
    assert.equal(next.view('p').me.target, '')
  }
  next.act('p', { type: 'travel', zone: 17 })
  assert.equal(next.view('p').me.zone, 16)
})
test('growth continues through level 50', () => {
  const p = newPlayer('a', '개척자', 2, 7)
  gainXp(p.body, 999999)
  assert.equal(p.body.level, 50)
})
test('group sharing and siege legality survive world persistence', () => {
  const seed = new World()
  for (const id of ['a', 'b']) seed.join(id, id.repeat(3), 0, 0)
  const fixture = seed.save()
  for (const p of fixture.players) {
    p.body.level = 10
    p.body.credits = 4000
  }
  const w = new World(fixture)
  w.tick(52000)
  for (const id of ['a', 'b']) {
    w.join(id, id.repeat(3), 0, 0)
    w.act(id, { type: 'social', op: 'create', group: 'guild', name: id.repeat(2) })
    w.act(id, { type: 'travel', zone: 17 })
    assert.equal(w.view(id).me.zone, 17)
  }
  w.act('a', { type: 'attack', id: 'b', pvp: true })
  w.tick(52050)
  w.tick(52250)
  assert.ok(w.view('b').me.hp < w.view('b').me.maxHp)
  assert.equal(w.view('a').me.crime, 0)
  assert.equal(w.view('a').social.siege.teams.length, 2)
  const w2 = new World(w.save())
  w2.tick(53000)
  w2.join('a', 'aaa', 0, 0)
  assert.equal(w2.view('a').social.guild?.name, 'aa')
})
test('weekly ballots track one roster across slots and process restarts', () => {
  const s = new World()
  s.tick(50000)
  for (const id of ['a', 'b']) s.join(id, id.repeat(2), 0, 0, 'a')
  const snap = s.save()
  for (const p of snap.players) {
    p.body.exhibit = true
    p.body.ore = 6
  }
  const w = new World(snap)
  for (const id of ['a', 'b']) w.join(id, id.repeat(2), 0, 0, 'a')
  for (const id of ['b', 'a', 'b', 'a']) {
    const cmd = { type: 'vote' as const, index: 1, rev: w.view(id).ballot.rev }
    assert.ok(validCommand(cmd))
    w.act(id, cmd)
    w.act(id, cmd)
  }
  const next = new World(w.save())
  next.join('b', 'bb', 0, 0, 'a')
  assert.equal(next.view('b').me.ore, 4)
  assert.deepEqual(next.view('b').ballot.votes, [0, 3, 0])
  assert.equal(next.view('b').ballot.donations, 4)
})
