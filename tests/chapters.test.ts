import { stage } from './stage'
import assert from 'node:assert/strict'
import test from 'node:test'
import { World } from '../server/world.js'
import { validCommand } from '../server/accounts.js'
import type { Cmd } from '../shared/protocol.js'
import { trialBoard } from '../shared/trial.js'

function seed() {
  const w = new World()
  w.tick(100000)
  for (const id of ['a', 'b']) {
    w.join(id, id.repeat(3), 0, 0)
    w.act(id, { type: 'talk', index: 0 })
    stage(w, id, 3)
  }
  return w.save()
}
function contract() {
  const s = seed()
  s.disk = { x: 0, z: 15 }
  for (const p of s.players) Object.assign(p.body, { z: 15, x: 0 })
  const w = new World(s)
  for (const id of ['a', 'b']) w.join(id, id.repeat(3), 0, 0)
  const act = (id: string, c: Cmd) => {
    assert.ok(validCommand(c))
    w.act(id, c)
  }
  act('a', { type: 'pickup' })
  act('a', { type: 'escort', op: 'offer', guard: 'b', fee: 45 })
  act('b', { type: 'escort', op: 'accept', id: w.view('b').escort!.id })
  assert.ok(w.view('b').escort?.active)
  return { w, act }
}
test('delivery pays the bodyguard exactly once, including after restart', () => {
  const { w, act } = contract()
  for (let t = 100050; t <= 140000; t += 50) w.tick(t)
  assert.ok(w.view('a').escort?.eligible)
  act('a', { type: 'deliver' })
  act('a', { type: 'deliver' })
  const after = new World(w.save())
  assert.equal(after.view('a').me.credits, 335)
  assert.equal(after.view('b').me.credits, 225)
  assert.equal(after.view('a').escort, null)
})
test('breaking the escort contract on attack refunds the fee and incurs the crime', () => {
  const { w, act } = contract()
  act('b', { type: 'attack', id: 'a', pvp: true })
  w.tick(100050)
  assert.equal(w.view('a').me.credits, 180)
  assert.equal(w.view('b').me.crime, 10)
  assert.equal(w.view('a').escort, null)
})
test('a complete archive leads to a persistent first verdict and its private record through the real command interface', () => {
  const s = seed()
  const hero = s.players[0].body
  hero.exhibit = true
  hero.quests!.registered = 254
  hero.zone = 0
  const w = new World(s)
  w.join('a', 'aaa', 0, 0)
  const act = (c: Cmd) => {
    assert.ok(validCommand(c))
    w.act('a', c)
  }
  act({ type: 'trial', op: 'start', rev: 0 })
  const state = () => w.view('a').me.trial!
  const board = trialBoard(state().seed)
  const choice = [0, 1, 2, 3].find((n) => !board.strikes.includes(n))!
  const twins = board.drawers
    .map((s, i) => (board.drawers.some((p, j) => p.art === s.art && j !== i) ? i : -1))
    .filter((n) => n >= 0)
  act({ type: 'trial', op: 'step', rev: 1, choice })
  act({ type: 'trial', op: 'merge', rev: 2, picks: [twins[0], twins[1]] })
  const wire = twins.map((n) => board.names.indexOf(board.drawers[n].name))
  act({ type: 'trial', op: 'wire', rev: 3, picks: [wire[0], wire[1]] })
  act({ type: 'trial', op: 'verdict', rev: 4, choice: 1 })
  assert.equal(state().stage, 'closed')
  const after = new World(w.save())
  assert.equal(after.view('a').me.trial?.title, '빈 디스켓의 주인')
  assert.equal(after.view('a').me.trial?.records.length, 1)
  assert.ok(!after.view('a').players.some((s) => 'trial' in s))
})
