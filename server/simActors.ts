import { borders, roadPoint } from '../shared/continent.js'
import { gearBonus } from '../shared/gear.js'
import { growth } from '../shared/field.js'
import { bootBonus } from '../shared/boot.js'
import { equipment } from '../shared/market.js'
import { areas } from '../shared/expedition.js'
import { jobs, races, racial } from '../shared/catalog.js'
import type { Entity, Point, Self } from '../shared/protocol.js'

/** Server state lives beside the public snapshot. Nobody else sees private
 * cooldowns, threats, queues, wallet or reservations. */
export interface Combatant {
  body: Entity
  slowUntil: number
  immuneUntil: number
  attackReady: number
}

export interface Player extends Combatant {
  body: Self
  messages: string[]
  online: boolean
  leaveAt: number
  driving?: Point
  driveUntil?: number
  tap?: Point
  driveBegan?: number
  dest?: Point
  chasing?: boolean
  queuedSkill?: number
  queuedUntil?: number
  hostile: boolean
  skillReady: number
  hasteUntil: number
  combatUntil: number
  pvpUntil: number
  redUntil: number
  detainedUntil: number
  lastChat: number
  pveAt?: number
  activeHuntMs: number
}

export type Mob = Combatant & {
  home: Point
  zone: number
  respawnAt: number
  phase?: number
  nextSkill?: number
  warned?: boolean
  vanishes?: number
  strength: number
  threat: Map<string, { damage: number; lastHit: number }>
}

export const weaponPower = (s: Self) =>
  ((jobs[s.job].power + races[s.race].power + 3 * (s.level - 1)) * (1 + 0.03 * (s.broken ? 0 : s.plus)) +
    bootBonus(s).power +
    equipment(s).power +
    gearBonus(s).power) *
  growth(s).power

export const armor = (s: Self) =>
  gearBonus(s).armor +
  growth(s).armor +
  jobs[s.job].armor +
  races[s.race].armor +
  bootBonus(s).armor +
  equipment(s).armor +
  (s.level - 1) * 2
export const expGoal = (level: number) => 36 + (level - 1) * 22

export function newPlayer(id: string, name: string, race: number, job: number): Player {
  const hp = jobs[job].hp + races[race].hp
  const mp = jobs[job].mp + races[race].mp
  return {
    body: {
      id,
      name,
      race,
      job,
      level: 1,
      x: 0,
      z: 4,
      angle: 0,
      zone: 0,
      hp,
      maxHp: hp,
      mp,
      maxMp: mp,
      xp: 0,
      nextXp: expGoal(1),
      credits: 180,
      potions: 5,
      ore: 1,
      plus: 0,
      kills: 0,
      exhibit: false,
      cds: Array(jobs[job].skills.length).fill(0),
      potionAt: 0,
      traitAt: 0,
      target: '',
      carrying: false,
      bounty: 0,
      crime: 0,
    },
    messages: [],
    online: true,
    leaveAt: 0,
    hostile: false,
    attackReady: 0,
    skillReady: 0,
    immuneUntil: 0,
    slowUntil: 0,
    hasteUntil: 0,
    combatUntil: 0,
    pvpUntil: 0,
    redUntil: 0,
    detainedUntil: 0,
    lastChat: 0,
    activeHuntMs: 0,
  }
}

export function gainXp(s: Self, xp: number) {
  if (s.level >= 50) return
  s.xp += xp
  while (s.level < 50 && s.xp >= s.nextXp) {
    s.xp -= s.nextXp
    s.nextXp = expGoal(++s.level)
    const f = (s.field ??= {})
    f.baseHp = (f.baseHp ?? s.maxHp) + 16
    f.baseMp = (f.baseMp ?? s.maxMp) + 2
    const next = growth(s)
    s.hp = s.maxHp = next.hp
    s.mp = s.maxMp = next.mp
  }
  if (s.level === 50) s.xp = s.nextXp
}

const groups = [false, true].flatMap((underground) =>
  areas.map((a, i) => {
    const level = a.level + (underground ? 2 : 0)
    return {
      level,
      names: [...a.mobs, a.boss],
      hp: Math.round([75, 145, 210, 320, 465, 600, 770, 940][i] * (underground ? 1.32 : 1)),
      power: [7, 14, 23, 33, 45, 61, 80, 99][i] + (underground ? 6 : 0),
    }
  }),
)
const homes = [
  [0, 6],
  [-5, 8],
  [5, 8],
  [-8, 1],
  [7, 1],
  [-4, -5],
  [4, -5],
  [-13, -8],
  [13, -8],
  [-14, 10],
  [13, 10],
  [-8, -14],
  [11, -14],
]

export function population(): Mob[] {
  return groups.flatMap((group, i) =>
    homes.map(([x, z], n) => {
      const boss = n === homes.length - 1
      const zone = i + 1
      const variant = boss ? i % 4 : n % 4
      const level = group.level + (boss ? 3 : variant % 3)
      const hp = boss ? group.hp * 6 : group.hp + variant * 8
      return {
        body: {
          id: 'mob-' + zone + '-' + n,
          name: group.names[boss ? 4 : variant],
          variant,
          boss,
          x,
          z,
          level,
          hp,
          maxHp: hp,
          angle: Math.atan2(-x, 10 - z),
        },
        zone,
        home: { x, z },
        respawnAt: 0,
        threat: new Map(),
        strength: group.power + (boss ? 8 : variant),
        immuneUntil: 0,
        slowUntil: 0,
        attackReady: 0,
      }
    }),
  )
}

// Keep old spawn IDs stable for existing saves. Every approach has its own hunting packs.
export function outdoorPopulation() {
  const core = population()
  const extra: Mob[] = []
  for (let zone = 1; zone <= 8; zone++) {
    const base = core.filter((m) => m.zone === zone && !m.body.boss)
    for (const exit of borders[zone]) {
      for (const [j, t] of [0.47, 0.69].entries()) {
        const p = roadPoint(zone, exit, t)
        for (let i = 0; i < 3; i++) {
          const source = base[(i + j + zone + exit.to) % 4]
          const side = (j ? 1 : -1) * (6 + i * 1.8)
          const x = p.x + exit.dz * side + exit.dx * (i - 1) * 4,
            z = p.z - exit.dx * side + exit.dz * (i - 1) * 4
          const id = ['wild', zone, exit.to, j, i].join('-')
          extra.push({ ...source, home: { x, z }, body: { ...source.body, id, x, z }, threat: new Map() })
        }
      }
    }
  }
  return core.concat(extra)
}
/** Resolve the server's saved ancestry, never a client-provided ability.
 * A failed or redundant cast does not start the cooldown. */
export function activateRace(p: Player, now: number): string | undefined {
  const b = p.body
  if ((b.traitAt ?? 0) > now) return
  switch (b.race) {
    case 0:
      if (b.hp === b.maxHp && b.mp === b.maxMp) return '생명력과 마나가 이미 가득 찼습니다.'
      b.hp = Math.min(b.maxHp, b.hp + Math.ceil((b.maxHp * (1 + bootBonus(b).heal) * 20) / 100))
      b.mp = Math.min(b.maxMp, b.mp + 20)
      break
    case 1:
      p.hasteUntil = now + 5000
      break
    case 2:
      b.guardUntil = now + 5000
      break
    case 3: {
      const soonest = Math.min(...b.cds.filter((cd) => cd > now))
      if (!Number.isFinite(soonest)) return '재사용 대기 중인 기술이 없습니다.'
      b.cds[b.cds.indexOf(soonest)] = 0
      break
    }
    case 4:
      if (b.hp === b.maxHp) return '생명력이 이미 가득 찼습니다.'
      b.hp = Math.min(b.maxHp, b.hp + Math.ceil((b.maxHp * (1 + bootBonus(b).heal) * 35) / 100))
      break
    case 5: {
      if (!b.cds.some((cd) => cd > now)) return '재사용 대기 중인 기술이 없습니다.'
      const price = Math.ceil((b.maxHp * 15) / 100)
      if (b.hp <= price) return '태엽을 되감기 위한 생명력이 부족합니다.'
      b.hp -= price
      b.cds.fill(0)
      break
    }
    case 6:
      p.hasteUntil = Math.max(p.hasteUntil, now + 3000)
      b.guardUntil = Math.max(b.guardUntil ?? 0, now + 3000)
      break
    case 7:
      if (b.mp === b.maxMp && p.slowUntil <= now) return '마나가 가득 차 있고 둔화 상태가 아닙니다.'
      b.mp = Math.min(b.maxMp, b.mp + 60)
      p.slowUntil = 0
      break
    default:
      return
  }
  b.traitAt = now + 40_000
  return racial[b.race][0] + ' 발동'
}
