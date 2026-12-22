import { test } from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../server/world'
import { npcs } from '../shared/catalog'
import { guide, conversation, residents } from '../src/guide'
import { areas, objectives } from '../shared/expedition'
function world() {
  const w = new World()
  w.tick(1000)
  w.join('a', '첫모험', 0, 0)
  return w
}
test('first goal directly talks, hunts and returns to hand in without a map search', () => {
  const w = world(),
    step = () => guide(w.view('a'))
  assert.equal(step().action, 'npc:0')
  w.act('a', { type: 'talk', index: 0 })
  assert.equal(step().action, 'go:1')
  w.act('a', { type: 'travel', zone: 1 })
  assert.equal(step().action, 'hunt')
  const v = w.view('a')
  v.me.kills = 3
  assert.equal(guide(v).action, 'go:0')
  v.me.zone = 0
  assert.equal(guide(v).action, 'npc:0')
  v.me.exhibit = true
  assert.equal(guide(v).action, 'go:2')
})
test('all nine residents have purpose, conversation, a distinct personal follow-up and role action', () => {
  const v = world().view('a')
  assert.equal(residents.length, npcs.length)
  const seen = new Set<string>()
  for (let i = 0; i < npcs.length; i++) {
    v.me.zone = npcs[i].zone
    const line = conversation(i, v)
    assert.ok(line.speech.length > 20 && line.options.length >= 1)
    assert.ok(residents[i].question && residents[i].reply.length > 24)
    seen.add(residents[i].reply)
  }
  assert.equal(seen.size, 9)
})
test('next steps reflect field progress, puzzles, carried disks and final registration', () => {
  const w = world()
  w.act('a', { type: 'talk', index: 0 })
  const v = w.view('a'),
    m = v.me
  m.exhibit = true
  for (let i = 1; i < areas.length; i++) {
    m.zone = i + 1
    assert.equal(guide(v).action, 'hunt')
    m.quests!.field[i] = objectives[i].field
    assert.equal(guide(v).action, 'go:' + (i + 9))
    m.zone = i + 9
    assert.equal(guide(v).action, 'clue:' + i)
    m.quests!.inspected |= 1 << i
    assert.equal(guide(v).action, 'go:0')
    m.zone = 0
    assert.equal(guide(v).action, 'register:' + i)
    m.quests!.registered |= 1 << i
  }
  assert.equal(guide(v).action, 'trial')
  m.zone = 3
  m.carrying = true
  assert.equal(guide(v).action, 'disk')
})

test('first hunt suggests an available attack with the current binding, never a locked or unaffordable one', () => {
  const w = new World()
  w.tick(10000)
  w.join('p', '시위', 0, 1)
  w.act('p', { type: 'keys', keys: '973456F' })
  w.act('p', { type: 'travel', zone: 1 })
  const v = w.view('p')
  assert.match(guide(v).detail, /\[9\].*탐색탄/)
  v.me.target = v.mobs[0].id
  v.me.cds[0] = v.now + 3000
  assert.match(guide(v).detail, /\[7\].*자기 그물/)
  v.me.mp = 0
  assert.doesNotMatch(guide(v).detail, /\[[0-9F]\]/)
})
