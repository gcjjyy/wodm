import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gainXp, newPlayer } from '../server/simActors'
import { World } from '../server/world'
import { Drive } from '../server/drive'
import { driveTitle, driveDay } from '../shared/drive'
import { driveModel } from '../src/driveModels'
import { Box3 } from 'three'

test('drive models animate with distinct silhouettes and finite bounds', () => {
  const sizes = new Set<string>()
  for (let n = 0; n < 4; n++) {
    const g = driveModel(n)
    g.userData.update(3.1, true, true)
    const box = new Box3().setFromObject(g, true)
    assert.ok(box.min.y > -0.2 && box.max.y > 1 && box.max.y < 2.5)
    sizes.add(JSON.stringify(box))
  }
  assert.equal(sizes.size, 4)
})
test('drive rejects low level, lets four heroes clear without upgrades, and restores a live shield after restart', () => {
  let w = new World(),
    now = 100000
  w.tick(now)
  const ids = ['one', 'two', 'three', 'four']
  for (const id of ids) w.join(id, id, 0, 0)
  const enter = { type: 'travel', zone: 18 } as const
  w.act(ids[0], enter)
  assert.equal(w.view('one').me.zone, 0)
  const data = w.save()
  for (const { body } of data.players) gainXp(body, 999999)
  w = new World(data)
  for (const id of ids) {
    w.join(id, id, 0, 0)
    w.act(id, enter)
  }
  w.act('one', { type: 'attack', id: 'two', pvp: true })
  assert.equal(w.view('one').me.target, '')
  const seen = new Set<string>()
  for (let i = 0; i < 4800; i++) {
    w.tick((now += 50))
    if (i % 5) continue
    const v = w.view('one'),
      step = v.drive!.step
    if (step === 'shield' && !seen.has(step)) {
      w = new World(structuredClone(w.save()))
      for (const id of ids) w.join(id, id, 0, 0)
      assert.equal(w.view('one').drive!.step, 'shield')
      w.act('one', { type: 'attack', id: 'drive-core' })
      assert.equal(w.view('one').me.target, '')
    }
    seen.add(step)
    if (step === 'won') break
    const target = v.mobs.find((m) => !m.boss) || v.mobs[0]
    for (const id of ids) {
      const b = w.view(id).me
      if (b.hp === 0) {
        w.act(id, { type: 'revive' })
        w.act(id, enter)
        continue
      }
      if (b.hp < b.maxHp * 0.55 && b.potions) w.act(id, { type: 'potion' })
      if (target && b.target !== target.id) w.act(id, { type: 'attack', id: target.id })
    }
  }
  assert.deepEqual([...seen], ['ready', 'guards', 'core', 'shield', 'overclock', 'won'])
  for (const id of ids) {
    const v = w.view(id)
    assert.equal(v.me.drive?.clears, 1)
    assert.equal(v.me.gear?.originals?.[7], 1)
    assert.equal(v.me.gear?.fragments?.[7], 2)
    w.act(id, { type: 'field', op: 'badge', index: 12 })
    assert.equal(w.view(id).me.badge, driveTitle)
  }
  w.tick(now + 31000)
  assert.equal(w.view('one').drive?.step, 'ready')
  assert.equal(w.view('one').mobs.length, 2)
})
test('only active contributors qualify; daily and repeat loot, hard HP gate and timeout are server enforced', () => {
  const team = ['fighter', 'medic', 'spectator'].map((id) => newPlayer(id, id, 0, 0))
  for (const p of team) p.body.zone = 18
  const [fighter, medic, idle] = team
  const win = (start: number) => {
    const d = new Drive()
    d.credit(fighter, 550, start)
    d.support(medic, fighter, 260, start)
    d.support(idle, idle, 900, start)
    for (const u of d.units) u.body.hp = 0
    d.tick(start + 1, team)
    const core = d.units[0]
    core.body.hp -= d.limit(core, 999999)
    assert.equal(core.body.hp, core.body.maxHp / 2)
    d.tick(start + 2, team)
    assert.equal(d.limit(core, 99), 0)
    for (const u of d.units.slice(1)) u.body.hp = 0
    d.tick(start + 3, team)
    core.body.hp = 0
    d.tick(start + 4, team)
    assert.equal(d.step, 'won')
  }
  win(10000)
  win(40000)
  win(620000)
  win(86410000)
  assert.equal(fighter.body.drive?.clears, 4)
  assert.equal(medic.body.gear?.originals?.[7], 2)
  assert.equal(medic.body.gear?.fragments?.[7], 6)
  assert.equal(idle.body.drive, undefined)
  assert.equal(driveDay(Date.UTC(2026, 11, 21, 20)), driveDay(Date.UTC(2026, 11, 21, 19, 59)) + 1)
  const d = new Drive()
  d.credit(fighter, 300, 1000)
  d.tick(301000, team)
  assert.equal(d.step, 'lost')
  assert.equal(fighter.body.drive?.clears, 4)
  d.tick(331000, team)
  assert.equal(d.view('fighter', 1).points, 0)
})
