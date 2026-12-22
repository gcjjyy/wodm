import { test } from 'node:test'
import assert from 'node:assert/strict'
import { World } from '../server/world'
import { LocalMotion } from '../src/movement'
import { validCommand } from '../server/accounts'

function session() {
  const w = new World()
  w.tick(50000)
  w.join('s', '수리공', 0, 1)
  return w
}

test('releasing WASD immediately ends predicted movement even before the release is acknowledged', () => {
  const w = session(),
    m = new LocalMotion()
  const view = w.view('s')
  m.receive(view, 0)
  m.push({ type: 'drive', x: 1, z: 0 }, 0)
  const x = m.sample(60).x
  assert.ok(x > 0)
  const release = m.push({ type: 'release' }, 60)
  assert.equal(m.sample(100).x, x)
  m.receive(view, 130)
  assert.equal(m.sample(150).x, x)
  assert.deepEqual(release, { type: 'release', seq: 2 })
})
test('predicted strafing respects the server shot direction and still moves sideways', () => {
  const w = session(),
    m = new LocalMotion()
  const v = w.view('s')
  v.me.angle = Math.PI
  v.me.target = 'mob-1-1'
  m.receive(v, 0)
  m.push({ type: 'drive', x: 1, z: 0 }, 0)
  const sample = m.sample(50)
  assert.ok(sample.x > 0.18)
  assert.equal(sample.angle, Math.PI)
})
test('skill bindings are private, survive save and restore, and never alter a second hero', () => {
  let w = session()
  w.join('b', '유리공', 0, 1, 's')
  const c = { type: 'keys', keys: '9734560' } as const
  assert.ok(validCommand(c))
  w.act('s', c)
  assert.equal(w.view('s').me.keys, '9734560')
  assert.equal(w.view('b').me.keys ?? '123456F', '123456F')
  assert.ok(!JSON.stringify(w.view('b').players).includes(c.keys))
  w = new World(w.save())
  w.join('s', '수리공', 0, 1)
  assert.equal(w.view('s').me.keys, '9734560')
  for (const keys of ['1123456', '1234567F', '12345', '123456Q', '１２３４５６７', '12345F\n']) {
    const command = { type: 'keys', keys } as const
    assert.equal(validCommand(command), false)
    w.act('s', command)
    assert.equal(w.view('s').me.keys, '9734560')
  }
  assert.equal(validCommand({ type: 'keys', keys: 1234567 }), false)
  w.act('s', { type: 'keys', keys: '123456F' })
  assert.equal(w.view('s').me.keys ?? '123456F', '123456F')
})

test('assignment swaps occupied keys, supports numpad and leaves typing and non-skill keys alone', async () => {
  const { rebind, skillKey } = await import('../shared/skillKeys')
  assert.equal(rebind('123456F', 0, '9'), '923456F')
  assert.equal(rebind('923456F', 1, '9'), '293456F')
  assert.equal(rebind('293456F', 6, '2'), 'F934562')
  assert.equal(skillKey('Numpad0'), '0')
  assert.equal(skillKey('Digit8'), '8')
  assert.equal(skillKey('KeyF'), 'F')
  assert.equal(skillKey('KeyQ'), undefined)
  assert.equal(skillKey('NumpadEnter'), undefined)
})
