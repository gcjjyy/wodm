import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Escorts } from '../server/escort.js'
import { newPlayer } from '../server/simActors.js'
import { type EscortCmd, validEscort } from '../shared/escort.js'

function setup() {
  let now = 1_800_000_000_000
  let es = new Escorts()
  const players = new Map(['carrier', 'guard', 'other'].map((id) => [id, newPlayer(id, id, 0, 0)]))
  for (const p of players.values()) p.body.zone = 3
  const c = players.get('carrier')!,
    g = players.get('guard')!
  c.body.carrying = true
  const act = (id: string, cmd: EscortCmd) => es.act(id, cmd, players, now)
  const view = (id = 'carrier') => es.view(id, players, now)
  const offer = () => act('carrier', { type: 'escort', op: 'offer', guard: 'guard', fee: 75 })
  const accept = () => act('guard', { type: 'escort', op: 'accept', id: view()!.id })
  const step = (ms: number = 50) => {
    while (ms > 0) {
      const dt = Math.min(50, ms)
      now += dt
      ms -= dt
      es.tick(players, now)
    }
  }
  const finish = (success: boolean) => es.finish('carrier', players, success)
  return {
    c,
    g,
    act,
    offer,
    accept,
    view,
    step,
    finish,
    players,
    betray: (a = 'guard', b = 'carrier') => es.betray(a, b, players),
    restart() {
      es = new Escorts(JSON.parse(JSON.stringify(es.save())))
    },
    skip(ms: number) {
      now += ms
      es.tick(players, now)
    },
  }
}

test('malformed fees, self-hiring, remote, broke, dead or diskless offers never lock funds', () => {
  const { offer, view, c, g, act } = setup()
  for (const fee of [0, -0.5, '2', NaN, 1.5, Infinity, 1001])
    assert.equal(validEscort({ type: 'escort', op: 'offer', guard: 'guard', fee }), false)
  for (const input of [
    null,
    {},
    { type: 'escort', op: 'accept', id: '' },
    { type: 'escort', op: 'cancel', id: 1 },
  ])
    assert.equal(validEscort(input), false)
  act('carrier', { type: 'escort', op: 'offer', guard: 'carrier', fee: 3 })
  act('carrier', { type: 'escort', op: 'offer', guard: 'guard', fee: 181 })
  c.body.carrying = false
  offer()
  c.body.carrying = true
  g.body.x = 26
  offer()
  g.body.x = 0
  g.body.zone = 0
  offer()
  g.body.zone = 3
  g.body.hp = 0
  offer()
  assert.equal(c.body.credits, 180)
  assert.equal(view(), null)
})

test('offers are private, reserved once, bound to recipient and id, stale accepts cannot sign replacement', () => {
  const { offer, view, c, g, act, step } = setup()
  offer()
  offer()
  assert.equal(view('other'), null)
  assert.equal(c.body.credits, 105)
  const id = view('guard')!.id
  act('other', { type: 'escort', op: 'accept', id })
  act('carrier', { type: 'escort', op: 'accept', id })
  assert.equal(view()?.active, false)
  act('guard', { type: 'escort', op: 'cancel', id })
  assert.equal(c.body.credits, 180)
  offer()
  act('guard', { type: 'escort', op: 'accept', id })
  assert.equal(view()?.active, false)
  step(60000)
  assert.equal(c.body.credits, 180)
  assert.equal(g.body.credits, 180)
  assert.equal(view(), null)
})

test('active contract survives save, restricts cancellation and pays exactly once after qualifying delivery', () => {
  const { c, g, offer, accept, step, restart, view, act, finish } = setup()
  offer()
  accept()
  const id = view()!.id
  act('carrier', { type: 'escort', op: 'cancel', id })
  act('guard', { type: 'escort', op: 'accept', id })
  assert.equal(view()?.active, true)
  step(20000)
  restart()
  step(19950)
  assert.equal(view()?.eligible, false)
  step(50)
  assert.equal(view()?.eligible, true)
  c.body.carrying = false
  finish(true)
  finish(true)
  restart()
  finish(false)
  assert.equal(view(), null)
  assert.equal(c.body.credits, 105)
  assert.equal(g.body.credits, 255)
})

test('delivery requires a live present escort and 40 seconds of proximity in the last minute', () => {
  for (const mode of ['late', 'absent', 'distant', 'stale', 'offline', 'dead', 'clock-jump']) {
    const { c, g, offer, accept, step, view, finish, skip } = setup()
    offer()
    accept()
    if (mode === 'clock-jump') skip(60000)
    else step(mode === 'late' ? 39950 : 40000)
    if (mode === 'absent') g.body.zone = 2
    if (mode === 'distant') g.body.x = 26
    if (mode === 'stale') {
      g.body.x = 26
      step(21000)
      g.body.x = 0
    }
    if (mode === 'offline') g.online = false
    if (mode === 'dead') g.body.hp = 0
    assert.equal(view()?.eligible, false, mode)
    finish(true)
    finish(false)
    assert.equal(c.body.credits, 180, mode)
    assert.equal(g.body.credits, 180, mode)
  }
})

test('rolling proximity includes non-contiguous seconds, expires old seconds and ignores out-of-range travel', () => {
  const { offer, accept, step, g, view } = setup()
  offer()
  accept()
  g.body.x = 25
  step(20000)
  g.body.x = 26
  step(20000)
  g.body.x = 25
  step(20000)
  assert.equal(view()?.nearSeconds, 40)
  assert.ok(view()?.eligible)
  g.body.x = 26
  step(1000)
  assert.equal(view()?.nearSeconds, 39)
})

test('death, drop, exit, withdrawal or contract timeout refund the carrier exactly once', () => {
  for (const mode of [
    'drop',
    'carrier death',
    'guard death',
    'offline',
    'leave',
    'cancel',
    'failed',
    'timeout',
  ]) {
    const { offer, accept, step, view, c, g, act, finish, skip } = setup()
    offer()
    accept()
    if (mode === 'drop') c.body.carrying = false
    if (mode === 'carrier death') c.body.hp = 0
    if (mode === 'guard death') g.body.hp = 0
    if (mode === 'offline') c.online = false
    if (mode === 'leave') g.body.zone = 0
    if (mode === 'cancel') act('guard', { type: 'escort', op: 'cancel', id: view()!.id })
    if (mode === 'failed') finish(false)
    if (mode === 'timeout') skip(900000)
    step()
    assert.equal(view(), null, mode)
    finish(true)
    assert.equal(c.body.credits, 180)
    assert.equal(g.body.credits, 180)
  }
})

test('only a signed escort betraying the carrier incurs betrayal; either attack ends contract', () => {
  const { offer, accept, view, step, c, g, finish, betray } = setup()
  offer()
  assert.equal(betray(), false)
  assert.equal(c.body.credits, 180)
  offer()
  accept()
  assert.equal(betray('other'), false)
  assert.equal(view()?.active, true)
  assert.equal(betray('carrier', 'guard'), false)
  assert.equal(c.body.credits, 180)
  offer()
  accept()
  step(40000)
  assert.equal(betray(), true)
  assert.equal(betray(), false)
  finish(true)
  assert.equal(c.body.credits, 180)
  assert.equal(g.body.credits, 180)
})

test('acceptance rechecks distance and no time before signature is payable', () => {
  const { offer, accept, step, c, g, view, finish } = setup()
  offer()
  step(40000)
  g.body.x = 26
  accept()
  assert.equal(view()?.active, false)
  g.body.x = 0
  accept()
  assert.equal(view()?.active, true)
  assert.equal(view()?.nearSeconds, 0)
  finish(true)
  assert.equal(c.body.credits, 180)
  assert.equal(g.body.credits, 180)
})

test('restoring a disconnected world returns held credits on first tick exactly once', () => {
  for (const signed of [false, true]) {
    const { offer, accept, c, g, view, restart, step, finish } = setup()
    offer()
    if (signed) accept()
    c.online = g.online = false
    restart()
    step()
    restart()
    step()
    finish(true)
    assert.equal(view(), null)
    assert.equal(c.body.credits, 180)
    assert.equal(g.body.credits, 180)
  }
})
