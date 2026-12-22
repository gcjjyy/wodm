import test from 'node:test'
import assert from 'node:assert/strict'
import { Accounts, validCommand } from '../server/accounts.js'

test('anonymous accounts own their characters, reserve NPCs, and enforce the roster limit', () => {
  const db = new Accounts(':memory:')
  const a = db.createToken(),
    b = db.createToken()
  assert.equal(db.list(a).length, 0)
  const hero = db.create(a, { name: '초록밤', race: 7, job: 9 })
  assert.equal(db.list(b).length, 0)
  assert.equal(db.list(a)[0].id, hero.id)
  assert.throws(() => db.create(a, { name: '테스트', race: 1.1, job: 0 }))
  for (const name of ['초록밤', '하늘소', 'OSPaggi', '<i>', '   '])
    assert.throws(() => db.create(b, { name, race: 1, job: 0 }))
  for (const name of ['여우', '황동']) db.create(a, { name, race: 0, job: 0 })
  assert.throws(() => db.create(a, { name: '동박', race: 0, job: 0 }))
  db.close()
})
test('invalid remote messages never reach simulation', () => {
  for (const bad of [
    null,
    {},
    [],
    { type: 'move', x: Infinity, z: 2 },
    { type: 'attack', id: 'test', pvp: 1 },
    { type: 'offer', id: 'me', amount: -1, price: 1 },
    { type: 'chat', text: 'a'.repeat(500) },
    { type: 'travel', zone: 19 },
  ])
    assert.equal(validCommand(bad), false)
  assert.equal(validCommand({ type: 'move', x: 15.2, z: -21 }), true)
})
test('new characters need training compatible with ancestry; denied names and slots are free', () => {
  const db = new Accounts(':memory:')
  const a = db.createToken()
  assert.throws(() => db.create(a, { race: 2, job: 2, name: '금속' }), /드워프/)
  assert.equal(db.list(a).length, 0)
  assert.equal(db.create(a, { race: 2, job: 7, name: '금속' }).job, 7)
  assert.throws(() => db.create(a, { race: 4, job: 6, name: '도끼' }), /오크/)
  db.close()
})

test('appearance is bound to the hero and invalid indices cannot reach the renderer', () => {
  const db = new Accounts(':memory:'),
    owner = db.createToken()
  const data = { name: '야경꾼', job: 0, race: 0 }
  for (const look of ['999999', '123', '<X>', [0, 0, 0, 0, 0, 0]])
    assert.throws(() => db.create(owner, { ...data, look }))
  const hero = db.create(owner, { ...data, look: '121206' })
  assert.equal(db.list(owner).find((h) => h.id === hero.id)?.look, '121206')
  db.close()
})
