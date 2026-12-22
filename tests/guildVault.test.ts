import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GuildVault } from '../server/guildVault'
import { validVault, type VaultCmd } from '../shared/guildVault'
import { blankGear, gearSlots } from '../shared/gear'
import { newPlayer, type Player } from '../server/simActors'
import { gearAct, wearGear } from '../server/gear'
import { Social } from '../server/social'
import type { SocialCmd } from '../shared/social'

function setup(spec = 1) {
  const players = new Map<string, Player>(),
    owners = new Map<string, string>()
  let box = new GuildVault(),
    now = 10000000
  const social = new Social()
  const hero = (id: string) => players.get(id)!
  const group = (id: string, c: SocialCmd) => social.act(id, c, players, now)
  for (const id of ['chief', 'officer', 'lender', 'buyer', 'other']) {
    const p = newPlayer(id, id, 0, 0)
    players.set(id, p)
    owners.set(id, 'session-' + id)
    Object.assign(p.body, { level: 50, gear: blankGear(), credits: 50000 })
    if (id === 'chief') group(id, { type: 'social', op: 'create', group: 'guild', name: '실험단' })
    else if (id !== 'other') {
      group('chief', { type: 'social', op: 'invite', group: 'guild', name: id })
      group(id, { type: 'social', op: 'accept', id: social.view(id, players, now).invites[0].id })
    }
  }
  const role = (r: 'member' | 'officer') =>
    group('chief', { type: 'social', op: 'role', group: 'guild', id: 'officer', role: r })
  role('officer')
  const body = (id: string) => hero(id).body
  body('lender').gear!.items.push({ spec, id: 7, plus: 2, option: 0, durability: 92, maker: '기증자' })
  body('lender').gear!.rev = 8
  const view = (id = 'chief') => box.view(id, players, social, now)
  const act = (
    id: string,
    op: VaultCmd['op'],
    item = view().entries[0]?.id ?? 1,
    rev = view().entries[0]?.rev ?? 0,
  ) => box.act(hero(id), { type: 'vault', op, id: item, rev }, players, social, now, owners)
  const deposit = () => act('lender', 'deposit', 7, 8)
  const tick = (ms = 0) => {
    now += ms
    box.tick(players, social, now)
  }
  const leave = (id: string) => {
    if (hero(id).online) group(id, { type: 'social', op: 'leave', group: 'guild' })
    else group('chief', { type: 'social', op: 'kick', group: 'guild', id })
    tick()
  }
  return {
    players,
    owners,
    hero,
    body,
    role,
    view,
    act,
    deposit,
    tick,
    leave,
    reload() {
      box = new GuildVault(JSON.parse(JSON.stringify(box.save())))
    },
    save() {
      return box.save()
    },
  }
}

test('vault validates item ID, revision, operation and no additional fields', () => {
  const base = { type: 'vault', op: 'borrow', id: 4, rev: 2 }
  assert.ok(validVault(base))
  for (const c of [
    null,
    {},
    { ...base, id: 0 },
    { ...base, rev: 1.5 },
    { ...base, op: 'unlock' },
    { ...base, by: 'lender' },
  ])
    assert.equal(validVault(c), false)
})
test('loan moves one instance, preserves attributes, denies all disposal and stores public guild history', () => {
  const f = setup()
  f.deposit()
  f.deposit()
  assert.equal(f.view().entries.length, 1)
  assert.equal(f.body('lender').gear!.items.length, 0)
  assert.equal(f.view('other').entries.length, 0)
  f.act('other', 'borrow')
  f.act('buyer', 'borrow')
  const p = f.hero('buyer'),
    i = p.body.gear!.items[0]
  assert.ok(i.loan)
  const base = { type: 'gear', id: i.id, rev: p.body.gear!.rev } as const
  for (const op of ['sell', 'store', 'lock', 'salvage', 'enhance'] as const)
    gearAct(p, op === 'sell' ? { ...base, op, price: 500 } : { ...base, op }, 10000000)
  assert.equal(p.body.gear!.rev, base.rev)
  gearAct(p, { ...base, op: 'equip', slot: 0 }, 10000000)
  assert.equal(gearSlots(p.body).worn, 1)
  wearGear(p, 9)
  f.reload()
  f.act('buyer', 'return')
  assert.equal(p.body.gear!.items.length, 0)
  assert.equal(f.view().entries[0].piece.durability, 83)
  assert.equal(f.view().entries[0].piece.maker, '기증자')
  assert.equal(f.view('officer').log.length, 3)
  assert.equal(f.view('other').log.length, 0)
})
test('legacy gear requires distinct officer accounts twice, with revocation and request expiration', () => {
  const f = setup(3)
  f.deposit()
  f.act('buyer', 'borrow')
  f.act('buyer', 'approve')
  f.act('chief', 'approve')
  f.act('chief', 'approve')
  f.owners.set('officer', 'session-chief')
  f.act('officer', 'approve')
  assert.equal(f.body('buyer').gear!.items.length, 0)
  f.owners.set('officer', 'session-office')
  f.role('member')
  f.tick()
  f.role('officer')
  f.act('officer', 'approve')
  assert.equal(f.body('buyer').gear!.items.length, 1)
  assert.ok(!JSON.stringify(f.save()).includes('session-'))
  const next = setup(3)
  next.deposit()
  next.act('buyer', 'borrow')
  next.act('chief', 'approve')
  next.tick(180000)
  next.act('officer', 'approve')
  assert.equal(next.body('buyer').gear!.items.length, 0)
})
for (const person of ['buyer', 'lender'])
  test(
    'leaving ' + person + ' returns equipped gear to the original owner by private mail, despite a full bag',
    () => {
      const f = setup()
      f.deposit()
      f.act('buyer', 'borrow')
      const p = f.hero('buyer')
      gearAct(
        p,
        { type: 'gear', op: 'equip', slot: 0, id: p.body.gear!.items[0].id, rev: p.body.gear!.rev },
        10000000,
      )
      f.hero('lender').online = false
      f.leave(person)
      f.reload()
      f.tick()
      assert.equal(f.body('buyer').gear!.items.length, 0)
      assert.equal(f.view('buyer').mail.length, 0)
      const mail = f.view('lender').mail[0]
      assert.equal(mail.piece?.id, 7)
      f.hero('lender').online = true
      f.body('lender').gear!.stock[0] = 99 * 32
      f.act('lender', 'claim', mail.id, 0)
      assert.equal(f.view('lender').mail.length, 1)
      f.body('lender').gear!.stock[0] = 0
      f.act('lender', 'claim', mail.id, 0)
      f.act('lender', 'claim', mail.id, 0)
      assert.equal(f.body('lender').gear!.items.length, 1)
      assert.equal(f.view('lender').mail.length, 0)
    },
  )
test('recalling the four-slot legacy backpack mails overflow without destroying the borrower’s materials', () => {
  const f = setup(82)
  f.deposit()
  f.act('buyer', 'borrow')
  f.act('chief', 'approve')
  f.act('officer', 'approve')
  const p = f.hero('buyer'),
    g = p.body.gear!
  gearAct(p, { type: 'gear', op: 'equip', slot: 9, id: g.items[0].id, rev: g.rev }, 10000000)
  p.body.gear!.stock[0] = 99 * 36
  f.act('lender', 'recall')
  assert.equal(gearSlots(p.body).bag, 32)
  assert.equal(
    f.view('buyer').mail.reduce((n, m) => n + (m.count ?? 0), 0),
    396,
  )
  assert.equal(f.view('lender').mail.length, 1)
})
test('a demotion cancels that officer approval, and expiry recovers gear from an offline member', () => {
  const f = setup(3)
  f.deposit()
  f.act('buyer', 'borrow')
  f.act('officer', 'approve')
  const stale = f.view().entries[0]
  f.role('member')
  f.tick()
  f.act('chief', 'approve', stale.id, stale.rev)
  assert.equal(f.view().entries[0].request?.first, undefined)
  f.act('chief', 'approve')
  assert.equal(f.body('buyer').gear!.items.length, 0)
  f.role('officer')
  f.act('officer', 'approve')
  assert.equal(f.body('buyer').gear!.items.length, 1)
  f.hero('buyer').online = false
  f.tick(86400000)
  assert.equal(f.view().entries[0].holder, undefined)
  assert.equal(f.body('buyer').gear!.items.length, 0)
  assert.equal(f.view().entries[0].piece.id, 7)
})
test('a full inventory or changed eligibility cannot consume the final approval', () => {
  const f = setup(3)
  f.deposit()
  f.act('buyer', 'borrow')
  f.act('chief', 'approve')
  f.body('buyer').gear!.stock[0] = 99 * 32
  f.act('officer', 'approve')
  assert.equal(f.view().entries[0].request?.first, 'chief')
  f.body('buyer').gear!.stock[0] = 0
  f.body('buyer').zone = 4
  f.act('officer', 'approve')
  assert.equal(f.view().entries[0].holder, undefined)
  f.body('buyer').zone = 0
  f.act('officer', 'approve')
  assert.equal(f.view().entries[0].holder, 'buyer')
})
