import type { Mob, Player } from './simActors.js'
import type { Skill } from '../shared/catalog.js'
import { beastEntry } from '../shared/beasts.js'
import { areaIndex } from '../shared/expedition.js'
import { blankGear, fits, mats } from '../shared/gear.js'
import { land } from '../shared/continent.js'
import { bound as clampRoom, distance } from '../shared/physics.js'
import { tell } from './simTrade.js'

type State = {
  target: string
  at: number
  hits: number
  last: string
  repeat: number
  until: number
  unfolded: boolean
  mark?: { x: number; z: number }
}
const memory = new WeakMap<Mob, State>()
function state(m: Mob, id: string, now: number) {
  let s = memory.get(m)
  if (!s || s.target !== id || s.at + 12000 <= now) {
    delete m.body.badge
    s = { target: id, at: now, hits: 0, last: '', repeat: 0, until: 0, unfolded: false }
    memory.set(m, s)
  }
  s.at = now
  return s
}
export function resetBeast(m: Mob) {
  if (m.body.boss || m.zone === 17) return
  memory.delete(m)
  delete m.body.badge
}
function entry(m: Mob) {
  if (m.body.boss) return
  return beastEntry(m.zone, m.body.variant ?? -1)
}
function valid(m: Mob, p: Player) {
  return (
    p.online && p.body.hp > 0 && p.body.zone === m.zone && m.body.hp > 0 && p.body.field?.practice == null
  )
}
export function beastStride(m: Mob, target: Player, now: number) {
  if (!valid(m, target) || !m.threat.has(target.body.id) || m.slowUntil > now) return 1
  const spec = entry(m)
  if (!spec) return 1
  const s = memory.get(m)
  if (spec.key === 1 && s?.mark) return 1.35
  if (spec.key === 2) return 1.12
  if (spec.key === 11 && !s?.hits) return 1.18
  if (spec.key === 25 && s?.mark) return 1.45
  return 1
}

/** Extra effects use only the existing resolved target. Never aggro a nearby player. */
export function beastHit(
  from: Mob | Player,
  to: Mob | Player,
  now: number,
  mobs: Mob[],
  skill?: Skill,
): number {
  const outgoing = 'threat' in from
  const m = outgoing ? from : 'threat' in to ? to : null
  const p = 'online' in from ? from : 'online' in to ? to : null
  if (!m || !p || !valid(m, p)) return 1
  const spec = entry(m)
  if (!spec) return 1
  const bound = land(m.zone) ? (n: number) => n : clampRoom
  const a = m.body,
    b = p.body,
    k = spec.key
  const dx = b.x - a.x,
    dz = b.z - a.z,
    d = Math.hypot(dx, dz) || 1
  if (!outgoing) {
    // Observations by another attacker must not clear the current target's warning.
    if (k !== 17 && k !== 31 && k !== 26 && k !== 3) return 1
    const s = state(m, memory.get(m)?.target ?? b.id, now)
    const stance = skill?.name ?? 'basic'
    s.repeat = s.last === stance ? s.repeat + 1 : 1
    s.last = stance
    if (k === 17 && s.repeat >= 3) return 0.7
    if (s.until > now) {
      if (k === 26) return skill ? 1.22 : 0.8
      if ((k === 3 || k === 31) && (Math.sin(a.angle) * dx + Math.cos(a.angle) * dz) / d > 0.6) return 0.72
    }
    return 1
  }
  if (!m.threat.has(b.id)) return 1
  const s = state(m, b.id, now)
  s.hits++
  if (s.hits === spec.every - 1) {
    s.mark = { x: b.x, z: b.z }
    a.badge = spec.move
    return 1
  }
  if (s.hits < spec.every) return 1
  s.hits = 0
  const mark = s.mark
  delete s.mark
  delete a.badge
  if ((b.guardUntil ?? 0) > now || (mark && distance(mark, b) >= 1.6)) {
    m.slowUntil = Math.max(m.slowUntil, now + 1100)
    return 1
  }
  const slow = (n: number) => (p.slowUntil = Math.max(p.slowUntil, now + n))
  const mana = (n: number) => (b.mp = Math.max(0, b.mp - n))
  const delay = (n: number) => (p.attackReady = Math.max(p.attackReady, now + n))
  const hurry = (unit: Mob, n: number) => (unit.attackReady = Math.max(now + 500, unit.attackReady - n))
  const push = (r: number) => {
    b.x = bound(b.x + (r * dx) / d)
    b.z = bound(b.z + (r * dz) / d)
  }
  const heal = (unit: Mob, r: number) =>
    (unit.body.hp = Math.min(unit.body.maxHp, unit.body.hp + Math.ceil(unit.body.maxHp * r)))
  const ally = (range: number) =>
    mobs.find(
      (other) =>
        other !== m &&
        other.zone === m.zone &&
        !other.body.boss &&
        other.body.hp > 0 &&
        other.threat.has(b.id) &&
        distance(other.body, a) <= range,
    )
  const edge = Math.max(Math.abs(b.x), Math.abs(b.z))
  switch (k) {
    case 0:
      slow(600)
      break
    case 1:
      push(0.5)
      break
    case 2:
      hurry(m, 190)
      break
    case 3:
      s.until = now + 1200
      break
    case 4:
      slow(800)
      return 1.08
    case 5: {
      const q = ally(6)
      if (q) heal(q, 0.06)
      break
    }
    case 6:
      push(1.1)
      break
    case 7:
      heal(m, 0.04)
      break
    case 8:
      push(-Math.min(d * 0.65, 0.9))
      slow(1000)
      break
    case 9:
      mana(3)
      p.skillReady = Math.max(p.skillReady, now + 520)
      break
    case 10: {
      const q = ally(5)
      if (q && q.body.hp > a.hp) {
        const n = Math.min(Math.floor((q.body.hp - a.hp) / 2), a.maxHp - a.hp)
        q.body.hp -= n
        a.hp += n
      }
      break
    }
    case 11:
      return 1.16
    case 12: {
      const q = ally(6)
      if (q) hurry(q, 280)
      break
    }
    case 13:
      push(0.8)
      slow(1200)
      break
    case 14:
      return edge >= 16 ? 1.25 : 1
    case 15:
      a.x = bound(a.x + (1.3 * dz) / d)
      a.z = bound(a.z - (1.3 * dx) / d)
      break
    case 16:
      slow(1600)
      break
    case 17:
      s.until = now + 1100
      return s.repeat >= 3 ? 1.15 : 1
    case 18:
      if (!s.unfolded && a.hp <= a.maxHp / 2) {
        heal(m, 0.15)
        s.unfolded = true
      }
      break
    case 19:
      push(1.8)
      delay(700)
      break
    case 20:
      slow(1000)
      return 1.12
    case 21:
      a.x = bound(b.x + dx / d)
      a.z = bound(b.z + dz / d)
      hurry(m, 300)
      break
    case 22:
      if (a.hp < a.maxHp / 2) {
        a.x = bound(a.x - (1.9 * dx) / d)
        a.z = bound(a.z - (1.9 * dz) / d)
        p.skillReady = Math.max(p.skillReady, now + 750)
      }
      break
    case 23:
      if (edge >= 15) {
        mana(7)
        return 1.12
      }
      break
    case 24:
      return 1.25
    case 25:
      hurry(m, 580)
      return 1.08
    case 26:
      s.until = now + 2000
      break
    case 27:
      delay(820)
      mana(4)
      break
    case 28:
      mana(6)
      return 1.18
    case 29: {
      const q = ally(8)
      if (q) {
        heal(q, 0.04)
        hurry(q, 400)
      }
      break
    }
    case 30:
      slow(1800)
      delay(840)
      break
    case 31:
      if (s.last && s.last !== 'basic') return 1.24
      s.until = now + 1700
      break
  }
  return 1
}

/** A single supplemental roll per loot-eligible kill. Regional base rewards stay separate. */
export function beastLoot(p: Player, m: Mob, roll = Math.random) {
  const spec = entry(m)
  if (!spec || m.zone !== p.body.zone || !p.online || roll() >= 0.25) return
  const b = p.body,
    i = areaIndex(m.zone)
  if (spec.drop < 0) {
    const s = b.season
    if (!s || s.prints & (1 << i) || s.fragments[i] >= 5 || m.body.variant === 0) return
    s.fragments[i]++
    tell(p, spec.name + ' · 기록편 +1')
    return
  }
  const gear = b.gear ?? blankGear()
  const updated = { ...gear, stock: gear.stock.slice() }
  updated.stock[spec.drop]++
  if (!fits(updated)) return tell(p, '가방에 추가 재료를 담을 공간이 없습니다.')
  b.gear = updated
  tell(p, spec.name + ' · ' + mats[spec.drop] + ' +1')
}
