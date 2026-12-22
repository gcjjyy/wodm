import { World } from '../server/world'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { jobs } from '../shared/catalog'
import {
  catalogue,
  gearBonus,
  gearSlots,
  gearSkill,
  validGear,
  blankGear,
  slotNames,
  type GearCmd,
} from '../shared/gear'
import { gearAct, gatherGear, gearDrop, wearGear, gearStalls, closeStall } from '../server/gear'
import { newPlayer, type Player } from '../server/simActors'
const now = 1000000
function hero(id = 'a', job = 0) {
  const p = newPlayer(id, id + '장인', 0, job)
  p.body.exhibit = true
  p.body.quests = {
    registered: 254,
    decisions: [],
    talked: 0,
    side: 0,
    inspected: 0,
    explored: 0,
    bosses: 0,
    field: [],
    underground: [],
  }
  p.body.level = 50
  p.body.credits = 500000
  p.body.gear = blankGear()
  p.body.gear.stock.fill(90)
  p.body.gear.plans = 255
  p.body.gear.fragments = Array(8).fill(12)
  p.body.goods = { equipped: {}, stock: { fuse: 20 } }
  return p
}
type Action<T> = T extends GearCmd ? Omit<T, 'type' | 'rev'> : never
function run(p: Player, c: Action<GearCmd>, clock = now, pool?: Map<string, Player>, free = false, roll = 0) {
  gearAct(p, { type: 'gear', rev: p.body.gear?.rev ?? 0, ...c }, clock, pool, free, roll)
  return p.body.gear!
}
test('107 distinct functional recipes cover ten slots, both rings and both jobs per family', () => {
  assert.equal(catalogue.length, 107)
  assert.equal(new Set(catalogue.map((d) => d.name)).size, 107)
  assert.equal(slotNames.length, 10)
  for (const [spec, d] of catalogue.entries()) {
    const p = hero('a', d.jobs?.[0])
    if (d.base !== undefined) run(p, { op: 'craft', spec: d.base, option: 0 })
    const s = run(p, { op: 'craft', spec, option: 0 })
    const it = s.items.find((i) => i.spec === spec)
    assert.ok(it, d.name + ' ' + p.messages.join(' '))
    run(p, { op: 'equip', id: it.id, slot: d.slot })
    assert.equal(gearSlots(p.body).worn, 1, d.name)
    assert.ok(gearBonus(p.body).armor + gearBonus(p.body).power > 0, d.name)
  }
  for (let j = 0; j < 10; j++) {
    const p = hero('b', j)
    const i = catalogue.findIndex((d) => d.grade === 3 && d.jobs?.includes(j))
    run(p, { op: 'craft', spec: i - 1, option: 0 })
    const it = run(p, { op: 'craft', spec: i, option: 0 }).items[0]
    run(p, { op: 'equip', id: it.id, slot: 0 })
    assert.ok(
      jobs[j].skills.some((skill) => gearSkill(p.body, skill) !== skill),
      jobs[j].name,
    )
  }
})
test('no forged option, negative cost, field town action, duplicate request or wrong job', () => {
  for (const c of [
    null,
    {},
    { op: 'craft', spec: 107, option: 0 },
    { op: 'repair', id: -1 },
    { op: 'craft', spec: 0, option: 7 },
    { op: 'sell', id: 1, price: -1 },
    { op: 'lock', id: 2, price: 3 },
  ])
    assert.equal(validGear({ type: 'gear', rev: 0, ...c }), false)
  const p = hero()
  p.body.zone = 1
  run(p, { op: 'craft', spec: 5, option: 0 })
  assert.equal(p.body.gear!.items.length, 0)
  p.body.zone = 0
  const it = run(p, { op: 'craft', spec: 5, option: 0 }).items[0]
  gearAct(p, { type: 'gear', rev: 0, op: 'craft', spec: 5, option: 0 }, now)
  assert.equal(run(p, { op: 'equip', id: it.id, slot: 0 }).items.length, 1)
  assert.equal(gearSlots(p.body).worn, 0)
})
test('durability, storage, lock cooldown, free repair and salvaging preserve prior snapshots', () => {
  const p = hero()
  const s = run(p, { op: 'craft', spec: 1, option: 0 })
  const id = s.items[0].id
  run(p, { op: 'equip', id, slot: 0 })
  wearGear(p, 100)
  assert.equal(gearBonus(p.body).power, 0)
  run(p, { op: 'repair', id }, now, undefined, true)
  assert.ok(gearBonus(p.body).power > 0)
  run(p, { op: 'remove', id })
  run(p, { op: 'store', id })
  assert.equal(gearSlots(p.body).storage, 1)
  run(p, { op: 'fetch', id })
  run(p, { op: 'lock', id })
  run(p, { op: 'salvage', id })
  run(p, { op: 'lock', id })
  assert.equal(run(p, { op: 'salvage', id }, now + 599999).items.length, 1)
  assert.equal(run(p, { op: 'salvage', id }, now + 600000).items.length, 0)
  assert.equal(s.items[0].durability, 100)
})
test('risky enhancement requires materials, cracks and repairs to four, hold gate prevents instant destruction', () => {
  const p = hero()
  const id = run(p, { op: 'craft', spec: 1, option: 0 }).items[0].id
  const forge = (roll = 0, clock = now) => run(p, { op: 'enhance', id }, clock, undefined, false, roll)
  for (let i = 1; i <= 4; i++) assert.equal(forge().items[0].plus, i)
  assert.ok(forge(0.97).items[0].cracked)
  assert.equal(run(p, { op: 'repair', id }).items[0].plus, 4)
  forge()
  forge()
  assert.equal(forge(0.98).items[0].plus, 6)
  run(p, { op: 'hold', id })
  assert.equal(forge(0.98, now + 999).items.length, 1)
  assert.equal(forge(0.98, now + 1000).items.length, 0)
  assert.equal(p.body.gear!.remains, 1)
  assert.equal(p.body.gear!.rubbings?.[1].maker, p.body.name)
})
test('gathering and boss fragments unlock permanent plans', () => {
  const p = newPlayer('a', 'a', 0, 0)
  assert.ok(gatherGear(p, 2))
  for (let i = 0; i < 5; i++) gearDrop(p, 4, true)
  assert.equal(run(p, { op: 'plan', region: 3 }).plans, 8)
})
test('stall trades a unique item exactly once, escrows a maker order and refunds unfilled orders', () => {
  const p = hero(),
    q = hero('b')
  const pool = new Map([
    ['a', p],
    ['b', q],
  ])
  const id = run(p, { op: 'craft', spec: 1, option: 0 }).items[0].id
  run(p, { op: 'sell', id, price: 200 })
  const key = gearStalls(pool)[0].key
  const c = { op: 'take', owner: 'a', key, id: 0 } as const
  run(q, c, now, pool)
  run(q, c, now, pool)
  assert.equal(q.body.credits, 499800)
  assert.equal(q.body.gear!.items[0].maker, 'a장인')
  assert.equal(p.body.gear!.items.length, 0)
  run(q, { op: 'order', spec: 1, option: 0, price: 300 })
  const piece = run(p, { op: 'craft', spec: 1, option: 0 }).items[0]
  run(p, { op: 'take', owner: 'b', key: gearStalls(pool)[0].key, id: piece.id }, now, pool)
  assert.equal(q.body.gear!.items.length, 2)
  assert.equal(q.body.credits, 499500)
  run(q, { op: 'order', spec: 1, option: 0, price: 500 })
  closeStall(q)
  closeStall(q)
  assert.equal(q.body.credits, 499500)
})

test('a full bag blocks a worn item crack without charging and locked options cannot be forged', () => {
  const p = hero()
  const id = run(p, { op: 'craft', spec: 1, option: 0 }).items[0].id
  run(p, { op: 'equip', id, slot: 0 })
  for (let i = 0; i < 4; i++) run(p, { op: 'enhance', id })
  const s = p.body.gear!
  s.stock[0] += 17 * 99
  assert.equal(gearSlots(p.body).bag, 32)
  const money = p.body.credits
  run(p, { op: 'enhance', id }, now, undefined, false, 0.95)
  assert.equal(p.body.credits, money)
  assert.equal(gearSlots(p.body).bag, 32)
})

test('both ring slots, trade locks and the specialist maker stamp survive storage and reload', () => {
  const p = hero()
  run(p, { op: 'specialize', index: 2 })
  run(p, { op: 'specialize', index: 0 })
  const first = run(p, { op: 'craft', spec: 76, option: 0 }).items[0]
  const second = run(p, { op: 'craft', spec: 76, option: 0 }).items[1]
  assert.equal(first.stamp, 2)
  run(p, { op: 'equip', slot: 7, id: first.id })
  run(p, { op: 'equip', slot: 8, id: second.id })
  assert.equal(gearSlots(p.body).worn, 2)
  p.body = JSON.parse(JSON.stringify(p.body))
  run(p, { op: 'remove', id: first.id })
  run(p, { op: 'lock', id: first.id })
  run(p, { op: 'store', id: first.id })
  run(p, { op: 'fetch', id: first.id })
  assert.equal(run(p, { op: 'sell', id: first.id, price: 200 }).offers.length, 0)
  assert.equal(p.body.gear!.items[0].stamp, 2)
})
test('99-unit stacks move atomically and map pins consume only on successful gathering', () => {
  const p = hero()
  const s = p.body.gear!
  s.stock[0] = 100
  run(p, { op: 'deposit', mat: 0 })
  assert.equal(p.body.gear!.stock[0], 1)
  assert.equal(p.body.gear!.vault[0], 99)
  assert.ok(gatherGear(p, 1))
  assert.equal(p.body.gear!.stock[0], 9)
  assert.equal(p.body.gear!.stock[13], 89)
  run(p, { op: 'withdraw', mat: 0 })
  assert.equal(p.body.gear!.stock[0], 108)
  p.body.gear!.stock.splice(0, 1, 108 + 16 * 99)
  assert.equal(gearSlots(p.body).bag, 32)
  assert.equal(gatherGear(p, 8, 15), false)
  assert.equal(p.body.gear!.stock[13], 89)
})
test('old saves acquire fragments by region and a rare original in addition to boss loot', () => {
  const p = hero()
  delete p.body.gear!.fragments
  gearDrop(p, 1, false, 0.02)
  assert.equal(p.body.gear!.fragments, undefined)
  gearDrop(p, 1, false, 0.019)
  gearDrop(p, 9, false, 0.039)
  gearDrop(p, 9, true, 0.1)
  gearDrop(p, 8, true, 0.099)
  assert.deepEqual(p.body.gear!.fragments, [5, 0, 0, 0, 0, 0, 0, 1])
  assert.deepEqual(p.body.gear!.originals, [0, 0, 0, 0, 0, 0, 0, 1])
})
test('restore consumes a matching original only on success and cannot replay', () => {
  const p = hero()
  const s = p.body.gear!
  p.body.credits = 0
  s.stock.fill(0)
  s.originals = [1]
  const spec = 83
  const restore = { op: 'restore', spec, option: 1 } as const
  assert.equal(validGear({ ...restore, type: 'gear', rev: 0, spec: 82 }), false)
  run(p, { ...restore, spec: 86 })
  assert.equal(p.body.gear!.rev, 0)
  s.items = Array.from({ length: 32 }, (_, i) => ({
    id: 100 + i,
    spec: 1,
    maker: 'a',
    durability: 100,
    plus: 0,
    option: 0,
  }))
  run(p, restore)
  assert.equal(p.body.gear!.originals?.[0], 1)
  s.items = []
  run(p, restore)
  run(p, restore)
  assert.equal(p.body.gear!.items.length, 1)
  assert.equal(p.body.gear!.originals?.[0], 0)
  assert.equal(p.body.gear!.fragments?.[0], 12)
  assert.equal(p.body.credits, 0)
})
test('region set tiers require intact worn parts and charge fragments exactly once', () => {
  const p = hero()
  for (const spec of [83, 84, 85]) {
    const s = run(p, { op: 'craft', spec, option: 0 })
    run(p, { op: 'equip', slot: catalogue[spec].slot, id: s.items.at(-1)!.id })
  }
  const s = p.body.gear!
  assert.equal(s.fragments?.[0], 0)
  assert.equal(run(p, { op: 'craft', spec: 83, option: 0 }).items.length, 3)
  assert.equal(gearBonus(p.body).speed, 0.12)
  s.items[2].cracked = true
  assert.equal(gearBonus(p.body).speed, 0)
  assert.equal(gearBonus(p.body).armor, 22)
  s.items[0].durability = 0
  assert.equal(gearBonus(p.body).armor, 11)
  s.items[0].durability = 100
  s.items[0].spec = 86
  assert.equal(gearBonus(p.body).armor, 19)
})
test('all 24 personal restorations unlock a permanent title across reconnects', () => {
  const p = hero('archive')
  p.body.gear!.stock.fill(0)
  p.body.gear!.originals = Array(8).fill(3)
  const w = new World()
  w.tick(now)
  const b = p.body
  w.join(b.id, b.name, b.race, b.job)
  const data = w.save()
  data.players[0].body = b
  const game = new World(data)
  game.join(b.id, b.name, b.race, b.job)
  game.tick(now)
  const badge = { type: 'field', op: 'badge', index: 11 } as const
  game.act(b.id, badge)
  assert.notEqual(game.view(b.id).me.badge, '원본의 증인')
  for (let i = 0; i < 24; i++) {
    game.act(b.id, { type: 'gear', op: 'restore', spec: 83 + i, rev: i, option: 0 })
  }
  assert.equal(game.view(b.id).me.gear?.restored, 0xffffff)
  const copy = new World(structuredClone(game.save()))
  copy.join(b.id, b.name, b.race, b.job)
  copy.tick(now + 1000)
  copy.act(b.id, badge)
  assert.equal(copy.view(b.id).me.badge, '원본의 증인')
})
