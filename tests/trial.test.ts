import assert from 'node:assert/strict'
import test from 'node:test'
import { newPlayer } from '../server/simActors'
import { trialAct } from '../server/trial'
import { trialBoard, trialSeason, validTrial, displayDisk, type TrialCmd } from '../shared/trial'

const epoch = Date.parse('2026-12-21T00:00:00+09:00')
const season = 84 * 86400000

function curator(prior = 0) {
  const p = newPlayer('t', '야간관장', 0, 0)
  p.body.exhibit = true
  p.body.quests = {
    registered: 254,
    field: [],
    underground: [],
    explored: 0,
    inspected: 0,
    side: 0,
    bosses: 0,
    talked: 0,
    decisions: [0, 0, 0, 0, 1, 0, 0, 0, prior],
  }
  return p
}

type Action<T> = T extends TrialCmd ? Omit<T, 'type' | 'rev'> : never
function act(p: ReturnType<typeof curator>, cmd: Action<TrialCmd>, now = epoch) {
  trialAct(p, { type: 'trial', rev: p.body.trial?.rev ?? 0, ...cmd }, now)
  return p.body.trial!
}

function evidence(seed: number) {
  const { strikes, drawers, names } = trialBoard(seed)
  const choice = [0, 1, 2, 3].find((i) => !strikes.includes(i))!
  const twins = drawers.flatMap((d, i) => (drawers.some((r, j) => i !== j && d.art === r.art) ? [i] : []))
  const pair: [number, number] = [twins[0], twins[1]]
  const wires: [number, number] = [names.indexOf(drawers[pair[0]].name), names.indexOf(drawers[pair[1]].name)]
  return { choice, pair, wires }
}

test('trial rejects spoofed fields, malformed evidence and duplicate drawers', () => {
  const base = { type: 'trial', rev: 0, op: 'start' }
  assert.ok(validTrial(base))
  for (const bad of [
    null,
    {},
    [],
    { ...base, rev: -1 },
    { ...base, rev: 1.5 },
    { ...base, rev: 1e20 },
    { ...base, title: '관장' },
    { ...base, op: 'step', choice: 4 },
    { ...base, op: 'verdict', choice: 2 },
    { ...base, op: 'sign' },
    ...[[1, 1], [0, 8], [1, 2, 3], ['1', 2], [0, 0.5], null].map((picks) => ({ ...base, op: 'wire', picks })),
  ])
    assert.equal(validTrial(bad), false)
})

test('every docket has one safe column, one pair of duplicate images and eight distinct witnesses', () => {
  const starts = new Set<number>()
  for (let seed = 0; seed < 100; seed++) {
    const board = trialBoard(seed)
    assert.deepEqual(board, trialBoard(seed))
    assert.equal(new Set(board.strikes).size, 3)
    assert.ok(board.strikes.every((i) => i >= 0 && i < 4))
    assert.equal(board.drawers.length, 8)
    assert.equal(new Set(board.drawers.map((d) => d.art)).size, 7)
    assert.equal(new Set(board.names).size, 8)
    assert.deepEqual(new Set(board.names), new Set(board.drawers.map((d) => d.name)))
    starts.add(evidence(seed).choice)
  }
  assert.equal(starts.size, 4)
})

test('a living visitor needs all eight exhibits and the central hall to play', () => {
  for (const mode of ['dead', 'gone', 'field', 'missing', 'last']) {
    const p = curator()
    if (mode === 'dead') p.body.hp = 0
    if (mode === 'gone') p.online = false
    if (mode === 'field') p.body.zone = 8
    if (mode === 'missing') p.body.exhibit = false
    if (mode === 'last') p.body.quests!.registered = 126
    assert.equal(act(p, { op: 'start' }), undefined)
  }
})

function terminals(p: ReturnType<typeof curator>, now = epoch) {
  const s = act(p, { op: 'start' }, now)
  const e = evidence(s.seed)
  assert.equal(act(p, { op: 'step', choice: e.choice }, now + 1000).stage, 'drawers')
  assert.equal(act(p, { op: 'merge', picks: e.pair }, now + 2000).stage, 'wire')
  return e
}

test('mistakes and expired terminals retry only that phase. Stale inputs cannot skip an exhibit', () => {
  const p = curator()
  const s = act(p, { op: 'start' })
  const { choice, pair, wires } = evidence(s.seed)
  assert.equal(act(p, { op: 'verdict', choice: 0 }), s)
  assert.equal(act(p, { op: 'step', choice: (choice + 1) % 4 }).misses, 1)
  trialAct(p, { type: 'trial', rev: s.rev, op: 'step', choice }, epoch)
  assert.equal(p.body.trial!.stage, 'floor')
  act(p, { op: 'step', choice })
  const other = [0, 1, 2].find((i) => !pair.includes(i))!
  assert.equal(act(p, { op: 'merge', picks: [pair[0], other] }).stage, 'drawers')
  const wired = act(p, { op: 'merge', picks: [pair[1], pair[0]] })
  assert.equal(wired.until, epoch + 15000)
  assert.equal(act(p, { op: 'retry' }), wired)
  assert.equal(act(p, { op: 'wire', picks: wires }, epoch + 15000), wired)
  const retry = act(p, { op: 'retry' }, epoch + 16000)
  assert.equal(retry.misses, 3)
  assert.equal(retry.until, epoch + 31000)
  assert.equal(act(p, { op: 'wire', picks: [wires[1], wires[0]] }, epoch + 17000).stage, 'wire')
  p.body = JSON.parse(JSON.stringify(p.body))
  const next = act(p, { op: 'wire', picks: wires }, epoch + 18000)
  assert.equal(next.stage, 'verdict')
  assert.equal(next.misses, 4)
  assert.equal(next.title, undefined)
})

function play(p: ReturnType<typeof curator>, choice: number, now: number, duration: number) {
  const { wires } = terminals(p, now)
  act(p, { op: 'wire', picks: wires }, now + 3000)
  return act(p, { op: 'verdict', choice }, now + duration)
}

test('the chosen ending grants one permanent title and episode reward, then the blank disk the next Korean day', () => {
  for (const choice of [0, 1]) {
    const p = curator()
    const before = p.body.potions
    const end = play(p, choice, epoch, 6000)
    assert.equal(end.stage, 'closed')
    assert.ok(end.title)
    assert.equal(p.body.quests!.decisions[8], choice + 1)
    assert.equal(p.body.potions, before + 3)
    assert.equal(displayDisk(end, epoch + 86400000 - 1), false)
    assert.ok(displayDisk(end, epoch + 86400000))
    assert.equal(act(p, { op: 'verdict', choice }, epoch + 6500), end)
    const replay = play(p, 1 - choice, epoch + 10000, 5000)
    assert.equal(replay.stage, 'verdict')
    const closed = act(p, { op: 'verdict', choice }, epoch + 15500)
    assert.equal(closed.firstClearAt, end.firstClearAt)
    assert.equal(closed.title, end.title)
    assert.equal(p.body.potions, before + 3)
    assert.equal(closed.records[0].bestMs, 5500)
    assert.equal(closed.records[0].clears, 2)
    assert.equal(end.records[0].clears, 1)
  }
})

test('old chapter decisions survive, and KST 12-week seasons preserve earlier personal records', () => {
  const p = curator(2)
  const before = p.body.potions
  const last = epoch + season - 1
  assert.equal(trialSeason(epoch), 1)
  assert.equal(trialSeason(last), 1)
  assert.equal(trialSeason(last + 1), 2)
  const end = play(p, 1, last - 6000, 6000)
  assert.equal(end.stage, 'closed')
  const next = play(p, 1, last + 1, 8000)
  assert.deepEqual(
    next.records.map((r) => [r.season, r.bestMs, r.clears]),
    [
      [2, 8000, 1],
      [1, 6000, 1],
    ],
  )
  assert.equal(p.body.potions, before)
  assert.equal(next.title, end.title)
})
