import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Ballot } from '../server/exhibit.js'
import { validVote } from '../shared/exhibit.js'
import { newPlayer } from '../server/simActors.js'

const monday = Date.parse('2026-12-21T05:00:00+09:00')
const week = 7 * 86400000
function player(id: string) {
  const p = newPlayer(id, '수장원' + id, 0, 0)
  p.body.exhibit = true
  p.body.ore = 10
  return p
}
test('only a present exhibitor can vote once per revision, with ore', () => {
  const ballot = new Ballot()
  const p = player('1')
  const now = monday + 1
  const cmd = { type: 'vote' as const, index: 2, rev: ballot.view('owner', now).rev }
  assert.equal(validVote(cmd), true)
  for (const c of [
    { ...cmd, index: -1 },
    { ...cmd, index: 3 },
    { ...cmd, index: 0.5 },
    { ...cmd, rev: Infinity },
    { ...cmd, rev: null },
  ])
    assert.equal(validVote(c), false)
  p.body.exhibit = false
  ballot.act('owner', p, cmd, now)
  p.body.exhibit = true
  p.body.zone = 1
  ballot.act('owner', p, cmd, now)
  assert.equal(p.body.ore, 10)
  p.body.zone = 0
  p.body.ore = 0
  ballot.act('owner', p, cmd, now)
  p.body.ore = 2
  ballot.act('owner', p, cmd, now)
  ballot.act('owner', p, cmd, now)
  assert.equal(p.body.ore, 1)
  assert.deepEqual(ballot.view('owner', now).votes, [0, 0, 1])
})
test('shared account limit, honor roll, stale requests and exact Monday 05 KST rollover survive restart', () => {
  let ballot = new Ballot()
  const a = player('1'),
    b = player('2')
  for (const p of [a, a, b, b]) {
    ballot.act('one', p, { type: 'vote', index: 2, rev: ballot.view('one', monday - 1).rev }, monday - 1)
  }
  const prev = ballot.view('one', monday - 1)
  assert.equal(prev.endsAt, monday)
  assert.equal(prev.donations, 4)
  assert.deepEqual(prev.votes, [0, 0, 3])
  assert.equal(ballot.view('two', monday - 1).donations, 0)
  assert.equal(
    prev.honors.reduce((n, h) => n + h.count, 0),
    4,
  )
  assert.equal(ballot.bonus(4), 0.1)
  ballot = new Ballot(JSON.parse(JSON.stringify(ballot.save())))
  ballot.tick(monday)
  ballot.act('one', a, { type: 'vote', index: 0, rev: prev.rev }, monday)
  const fresh = ballot.view('one', monday)
  assert.equal(fresh.endsAt, monday + week)
  assert.equal(fresh.donations, 0)
  assert.equal(fresh.active, 2)
  assert.deepEqual(fresh.votes, [0, 0, 0])
  assert.equal(ballot.bonus(4), 0)
  assert.equal(ballot.bonus(7), 0.1)
  assert.equal(ballot.bonus(15), 0.1)
  assert.equal(ballot.bonus(17), 0)
  assert.equal(a.body.ore, 8)
})
test('quiet weeks rotate, tied routes prefer the longest closed and missed weeks do not duplicate votes', () => {
  const b = new Ballot()
  b.tick(monday)
  b.tick(monday + week)
  assert.equal(b.view('a', monday + week).active, 1)
  const p = player('1')
  const vote = (index: number, t: number) =>
    b.act('a', p, { type: 'vote', index, rev: b.view('a', t).rev }, t)
  vote(0, monday + week)
  vote(2, monday + week)
  b.tick(monday + week * 2)
  assert.equal(b.view('a', monday + week * 2).active, 2)
  vote(2, monday + week * 2)
  b.tick(monday + week * 5)
  assert.equal(b.view('a', monday + week * 5).active, 1)
  assert.equal(b.bonus(13), 0.1)
})
