import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Market } from '../server/market'
import { itemCount, equipment, validMarket, type MarketCmd, recipes } from '../shared/market'
import { newPlayer } from '../server/simActors'

function create() {
  const players = new Map(['seller', 'first', 'second'].map((id) => [id, newPlayer(id, '상인' + id, 0, 0)]))
  const b = (id = 'seller') => players.get(id)!.body
  let market = new Market()
  const start = 1_800_000_000_000
  let now = start
  const act = (cmd: MarketCmd, id = 'seller') => market.act(id, cmd, players, now)
  const view = (id = 'seller') => market.view(id, now)
  return {
    players,
    b,
    act,
    view,
    step(ms: number) {
      market.tick(players, (now += ms))
    },
    restart() {
      market = new Market(JSON.parse(JSON.stringify(market.save())))
    },
  }
}

test('market input rejects inherited keys, unsafe counts, malformed prices and invalid gear slots', () => {
  for (const cmd of [
    null,
    {},
    { type: 'market', op: 'equip', item: 'ore' },
    { type: 'market', op: 'unequip', slot: 'toString' },
    { type: 'market', op: 'craft', item: 'ore', amount: 1 },
    { type: 'market', op: 'buy', id: '' },
    { type: 'market', op: 'list', item: 'constructor', amount: 1, price: 2 },
  ])
    assert.equal(validMarket(cmd), false)
  for (const n of [0, -1, Number.MAX_VALUE, NaN, 1.5, true, '2']) {
    assert.equal(validMarket({ type: 'market', op: 'list', item: 'potions', amount: n, price: 15 }), false)
    assert.equal(validMarket({ type: 'market', op: 'list', item: 'ore', amount: 1, price: n }), false)
  }
  assert.equal(validMarket({ type: 'market', op: 'list', item: 'ore', amount: 1, price: 100 }), true)
})

test('listing removes ore on first submission; one sale, one fee, offline settlement and no stale order after restart', () => {
  const { players, b, act, view, restart } = create()
  act({ type: 'market', op: 'list', item: 'ore', amount: 1, price: 101 })
  assert.equal(b().ore, 0)
  act({ type: 'market', op: 'list', item: 'ore', amount: 1, price: 101 })
  assert.equal(view().listings.length, 1)
  const id = view().listings[0].id
  act({ type: 'market', op: 'buy', id })
  act({ type: 'market', op: 'cancel', id }, 'first')
  assert.equal(view().listings.length, 1)
  restart()
  players.get('seller')!.online = false
  act({ type: 'market', op: 'buy', id }, 'first')
  act({ type: 'market', op: 'buy', id }, 'second')
  assert.equal(b('first').ore, 2)
  assert.equal(b('first').credits, 79)
  assert.equal(b('second').ore, 1)
  assert.equal(b('second').credits, 180)
  assert.equal(b().credits, 275)
  restart()
  assert.equal(view().listings.length, 0)
  assert.equal(view().history.length, 1)
  assert.equal(view('second').history.length, 0)
})

test('automatic 48-hour return and manual cancellation release stock exactly once', () => {
  const { act, b, view, restart, step } = create()
  act({ type: 'market', op: 'list', item: 'potions', amount: 3, price: 22 })
  const id = view().listings[0].id
  assert.equal(b().potions, 2)
  step(48 * 3600_000 - 1)
  assert.equal(b().potions, 2)
  restart()
  step(1)
  act({ type: 'market', op: 'cancel', id })
  act({ type: 'market', op: 'buy', id }, 'first')
  assert.equal(b().potions, 5)
  assert.equal(b('first').potions, 5)
  act({ type: 'market', op: 'list', item: 'potions', amount: 1, price: 22 })
  const newId = view().listings[0].id
  act({ type: 'market', op: 'cancel', id })
  assert.equal(b().potions, 4)
  act({ type: 'market', op: 'cancel', id: newId })
  assert.equal(b().potions, 5)
})

test('town and funds are checked on every action, including forged commands', () => {
  const { act, b, view } = create()
  b().zone = 3
  act({ type: 'market', op: 'list', item: 'ore', amount: 1, price: 300 })
  assert.equal(b().ore, 1)
  b().zone = 0
  b().crime = 50
  act({ type: 'market', op: 'list', item: 'ore', amount: 1, price: 300 })
  assert.equal(b().ore, 1)
  b().crime = 0
  act({ type: 'market', op: 'list', item: 'ore', amount: 1, price: 300 })
  const id = view().listings[0].id
  act({ type: 'market', op: 'buy', id }, 'first')
  assert.equal(b('first').credits, 180)
  b('first').credits = 1000
  b('first').zone = 2
  act({ type: 'market', op: 'buy', id }, 'first')
  assert.equal(view().listings.length, 1)
})

test('craft bulk is atomic; products can be listed and traded, worn items cannot', () => {
  const { act, b, view } = create()
  const forge: MarketCmd = { type: 'market', op: 'craft', item: 'fuse', amount: 1 }
  act(forge)
  assert.equal(b().ore, 1)
  assert.equal(b().credits, 180)
  b().ore = 9
  act({ type: 'market', op: 'craft', item: 'fuse', amount: 5 })
  assert.equal(b().ore, 9)
  act(forge)
  assert.equal(b().ore, 7)
  assert.equal(b().credits, 168)
  assert.equal(itemCount(b(), 'fuse'), 2)
  act({ type: 'market', op: 'list', item: 'fuse', amount: 1, price: 25 })
  act({ type: 'market', op: 'buy', id: view().listings[0].id }, 'first')
  assert.equal(itemCount(b('first'), 'fuse'), 1)
  act({ type: 'market', op: 'craft', item: 'edge', amount: 1 })
  assert.equal(itemCount(b(), 'edge'), 1)
  act({ type: 'market', op: 'equip', item: 'edge' })
  assert.deepEqual(equipment(b()), { power: 3, armor: 0 })
  assert.equal(itemCount(b(), 'edge'), 0)
  act({ type: 'market', op: 'list', item: 'edge', amount: 1, price: 101 })
  assert.equal(view().listings.length, 0)
  act({ type: 'market', op: 'unequip', slot: 'weapon' })
  act({ type: 'market', op: 'unequip', slot: 'weapon' })
  assert.equal(itemCount(b(), 'edge'), 1)
  assert.deepEqual(equipment(b()), { power: 0, armor: 0 })
})

test('every recipe can be made by players from base ore in a finite order', () => {
  const { act, b } = create()
  b().ore = 10000
  b().credits = 1000000
  b().level = 50
  for (const r of recipes) {
    const before = itemCount(b(), r.item)
    act({ type: 'market', op: 'craft', item: r.item, amount: 1 })
    assert.equal(itemCount(b(), r.item) - before, r.yield, r.item)
    // Restock inexpensive intermediate pieces for high tier equipment.
    if (['fuse', 'kit', 'circuit'].includes(r.item))
      act({ type: 'market', op: 'craft', item: r.item, amount: 10 })
  }
})

test('listing count is bounded and an expired slot can be reused after all items return', () => {
  const { act, b, view, step } = create()
  b().ore = 8
  for (let i = 0; i < 7; i++) act({ type: 'market', op: 'list', item: 'ore', amount: 1, price: 10 })
  assert.equal(view().listings.length, 6)
  assert.equal(b().ore, 2)
  step(48 * 3600_000)
  assert.equal(b().ore, 8)
  act({ type: 'market', op: 'list', item: 'ore', amount: 8, price: 99 })
  assert.equal(view().listings.length, 1)
  assert.equal(b().ore, 0)
})

test('equipment swap enforces level gates, refunds the old piece and never stacks duplicate bonuses', () => {
  const { act, b } = create()
  b().goods = { stock: { edge: 1, prism: 2, shell: 1, core: 1 }, equipped: {} }
  act({ type: 'market', op: 'equip', item: 'edge' })
  act({ type: 'market', op: 'equip', item: 'prism' })
  assert.equal(itemCount(b(), 'prism'), 2)
  assert.deepEqual(equipment(b()), { armor: 0, power: 3 })
  b().level = 8
  for (const item of ['prism', 'prism', 'shell', 'core'] as const) act({ type: 'market', op: 'equip', item })
  assert.equal(itemCount(b(), 'prism'), 1)
  assert.equal(itemCount(b(), 'edge'), 1)
  assert.deepEqual(equipment(b()), { armor: 27, power: 12 })
})
