import {
  formalCapacity,
  formalRadius,
  formalReserve,
  fuseHoldSeconds,
  siegeRadius,
  siegeXs,
  towerSeconds,
  writeSeconds,
  type GuildRef,
  type SiegePoint,
  type SiegeSide,
  type SiegeStage,
  type SiegeView,
} from '../shared/social.js'
import type { Player, Mob } from './simActors.js'
import { tell } from './simTrade.js'

const minute = 60_000
const week = 7 * 24 * 60 * minute
// 21:00 KST on the first Saturday after the Unix epoch.
const first = Date.UTC(1970, 0, 3, 12)
export const formalDuration = 40 * minute
export function scheduledStart(now: number) {
  const start = first + Math.floor((now - first + 15 * minute) / week) * week
  return now < start + formalDuration ? start : undefined
}

type Seat = { id: string; guild: string; away?: number }
type Side = SiegeSide & { seats: Seat[]; queue: string[] }
type Fighter = { player: Player; guild: GuildRef }
const clearPoint = (): SiegePoint => ({ owner: null, lead: null, progress: 0, contested: false })
const clearPoints = () => siegeXs.map(clearPoint)
const stageAt = (elapsed: number): SiegeStage =>
  elapsed < 0 ? 'ready' : elapsed < 10 * minute ? 'fuses' : elapsed < 30 * minute ? 'towers' : 'record'
const duration = { ready: 0, fuses: 10, towers: 30, record: 40 }
const waveAfter = (start: number, now: number) =>
  start + Math.max(1, 1 + Math.floor((now - start) / 20_000)) * 20_000
const ref = (g: GuildRef): GuildRef => ({ id: g.id, name: g.name })
const inside = (p: Player, x: number, radius: number) => Math.hypot(p.body.x - x, p.body.z) <= radius
const resetLead = (point: SiegePoint) => {
  point.progress = 0
  point.lead = null
  point.contested = false
}

export interface FormalState {
  start: number
  mercenary?: boolean
  supply?: { id: string; until: number }[]
  forward?: string[]
  guards?: Omit<Mob, 'threat'>[]
  stage: SiegeStage
  sides: Side[]
  points: SiegePoint[]
  gate: boolean
  held: number
  waveAt: number
  writer: string | null
  writerName: string | null
}

/** Persist completed objectives and the roster. Fresh observations are required
 * after a restart before any timer can advance. */
export class FormalSiege {
  readonly state: FormalState
  private last?: number
  private sentries: Mob[] = []

  constructor(start: number, saved?: FormalState) {
    this.state = saved
      ? structuredClone(saved)
      : {
          start,
          stage: 'ready',
          sides: [],
          points: clearPoints(),
          gate: false,
          held: 0,
          waveAt: start + 20_000,
          writer: null,
          writerName: null,
        }
    if (saved) {
      this.pause()
      this.sentries = (this.state.guards ?? []).map((g) => ({ ...g, threat: new Map() }))
    }
  }

  save(): FormalState {
    return structuredClone({ ...this.state, guards: this.sentries.map(({ threat, ...rest }) => rest) })
  }
  guards() {
    return this.sentries
  }
  guard(id: string, target: string) {
    if (this.side(id) !== this.state.sides[1] || !this.side(id)) return
    return this.sentries.find((m) => m.body.id === target && m.body.hp > 0)
  }
  forward(id: string) {
    const s = this.state,
      t = this.side(id)
    if (
      !t ||
      !['towers', 'record'].includes(s.stage) ||
      !s.points.some((p, i) => i !== 1 && p.owner === t.id)
    )
      return
    s.forward ??= []
    if (s.forward.includes(id)) s.forward = s.forward.filter((k) => k !== id)
    else s.forward.push(id)
  }
  private defend(attackers: Player[], now: number) {
    if (!this.state.mercenary || this.state.stage === 'ready') return
    if (!this.sentries.length) {
      this.sentries = siegeXs.map((x, i) => {
        const hp = i === 1 ? 360 : 240
        return {
          body: {
            id: 'guard-' + i,
            name: i === 1 ? '최강맥둥이 · 용병대장' : (i === 0 ? '서문' : '동문') + ' 용병',
            variant: i === 1 ? 3 : 2,
            x,
            z: -3,
            level: 14,
            hp,
            maxHp: hp,
            angle: 0,
          },
          zone: 17,
          home: { x, z: -3 },
          respawnAt: 0,
          threat: new Map(),
          strength: 24,
          immuneUntil: 0,
          slowUntil: 0,
          attackReady: 0,
        }
      })
    }
    for (const m of this.sentries) {
      m.threat.clear()
      if (!m.body.hp) continue
      const target = attackers
        .filter((p) => inside(p, m.home.x, 13))
        .sort(
          (a, b) =>
            Number(b.body.id === this.state.writer) - Number(a.body.id === this.state.writer) ||
            Math.hypot(m.body.x - a.body.x, m.body.z - a.body.z) -
              Math.hypot(m.body.x - b.body.x, m.body.z - b.body.z),
        )[0]
      if (target) m.threat.set(target.body.id, { damage: 1, lastHit: now })
    }
  }

  private pause() {
    const s = this.state
    for (const p of s.points) resetLead(p)
    if (!s.gate) s.held = 0
    this.stopWriting()
  }
  private stopWriting() {
    this.state.writer = null
    this.state.writerName = null
    resetLead(this.state.points[1])
  }
  damage(id: string) {
    if (this.state.writer === id) this.stopWriting()
  }

  private side(id: string) {
    return this.state.sides.find((t) => t.seats.some((slot) => slot.id === id && slot.away === undefined))
  }
  foes(a: string, b: string) {
    const x = this.side(a),
      y = this.side(b)
    return this.state.stage !== 'ready' && !!x && !!y && x !== y
  }
  view(id: string, base: SiegeView): SiegeView {
    const s = this.state,
      own = this.side(id)
    const waiting = s.sides.find((t) => t.queue.includes(id))
    const sides = s.sides.map(({ id, name, guilds, active, reserve }) => ({
      id,
      name,
      guilds,
      active,
      reserve,
    }))
    return {
      ...base,
      end: s.start + formalDuration,
      points: s.points.map((p) => ({ ...p, progress: Math.floor(p.progress + 1e-8) })),
      teams: sides.map(({ id, name }) => ({ id, name, score: 0 })),
      formal: {
        stage: s.stage,
        mercenary: s.mercenary,
        supplyAt: s.supply?.find((entry) => entry.id === id)?.until,
        forward: s.forward?.includes(id) ? [id] : [],
        until: s.start + duration[s.stage] * minute,
        gate: s.gate,
        held: Math.floor(s.held + 1e-8),
        sides,
        side: own?.id ?? waiting?.id ?? null,
        role: own ? 'active' : waiting ? 'reserve' : 'observer',
        writer: s.writerName,
        waveAt: s.waveAt,
      },
    }
  }

  // Registration remains provisional until 21:00. Afterwards missing
  // participants retain their seats for 60s and late parties fill vacancies.
  private enroll(field: Map<string, Fighter>, now: number, holder?: GuildRef, priority: string[] = []) {
    const s = this.state
    if (s.stage === 'ready') s.sides = []
    const present = new Map<string, GuildRef>()
    for (const { guild } of field.values()) present.set(guild.id, guild)
    const rank = (id: string) => (priority.includes(id) ? priority.indexOf(id) : Infinity)
    const candidates = [...present.values()].sort(
      (a, b) => Number(b.id === holder?.id) - Number(a.id === holder?.id) || rank(a.id) - rank(b.id),
    )
    if (!s.sides.length) {
      const defended = holder && present.has(holder.id)
      s.mercenary = !!(
        candidates.length &&
        !defended &&
        (priority.includes(candidates[0].id) || (field.size >= 3 && candidates.length === 1) || holder)
      )
      if (s.mercenary) {
        const g = { id: 'mercenary', name: '최강맥둥이 용병단' }
        s.sides.push({ ...g, guilds: [g], seats: [], queue: [], active: 0, reserve: 0 })
      }
    }
    for (const g of candidates) {
      if (s.sides.some((t) => t.guilds.some((h) => g.id === h.id))) continue
      if (s.sides.length < 2)
        s.sides.push({ ...ref(g), guilds: [ref(g)], seats: [], queue: [], active: 0, reserve: 0 })
      else {
        const t = s.sides.find((t) => t.guilds.length < 2)
        if (t) t.guilds.push(ref(g))
      }
    }
    for (const t of s.sides) {
      t.seats = t.seats.filter((slot) => {
        if (field.get(slot.id)?.guild.id === slot.guild) delete slot.away
        else slot.away ??= now
        return slot.away === undefined || slot.away + minute > now
      })
    }
    const taken = new Set(s.sides.flatMap((t) => t.seats.map((entry) => entry.id)))
    for (const t of s.sides) {
      const eligible = [...field.keys()].filter(
        (id) => !taken.has(id) && t.guilds.some((g) => g.id === field.get(id)!.guild.id),
      )
      const queue = new Set([...t.queue.filter((id) => eligible.includes(id)), ...eligible])
      t.queue = []
      for (const id of queue) {
        if (t.seats.length < formalCapacity) t.seats.push({ id, guild: field.get(id)!.guild.id })
        else if (t.queue.length < formalReserve) t.queue.push(id)
        else break
      }
      t.active = t.seats.filter((slot) => slot.away === undefined).length
      t.reserve = t.queue.length
    }
  }

  private respawn(field: Map<string, Fighter>, now: number) {
    const s = this.state
    if (now < s.waveAt) return
    s.waveAt = waveAfter(s.start, now)
    for (const [i, t] of s.sides.entries()) {
      for (const [j, slot] of t.seats.entries()) {
        const p = field.get(slot.id)?.player
        if (!p || slot.away !== undefined || p.body.hp > 0) continue
        const b = p.body
        b.hp = b.maxHp
        b.mp = b.maxMp
        b.x = ((j % 5) - 2) * 2
        const forward = s.forward?.includes(slot.id) && s.points.some((p, k) => k !== 1 && p.owner === t.id)
        b.z = (i === 0 ? -1 : 1) * (forward ? 8 : 13 + Math.floor(j / 5) * 2)
        b.angle = i === 0 ? 0 : Math.PI
        b.stunUntil = p.pvpUntil = p.slowUntil = p.combatUntil = 0
        tell(p, '[부트 성채] 아군과 함께 부활했습니다.')
      }
    }
  }

  private capture(i: number, armies: Player[][], elapsed: number) {
    const s = this.state,
      p = s.points[i]
    const radius = s.stage === 'fuses' ? siegeRadius : formalRadius
    const troops = armies.map((team) => team.filter((f) => inside(f, siegeXs[i], radius)).length)
    const a =
      (troops[0] ?? 0) +
      this.sentries.filter((m) => m.body.hp > 0 && Math.hypot(m.body.x - siegeXs[i], m.body.z) <= radius)
        .length
    const b = troops[1] ?? 0
    p.contested = !!a && a === b
    if (p.contested) return
    const leader = s.sides[a > b ? 0 : 1]?.id
    if (!leader || (!a && !b) || leader === p.owner) return resetLead(p)
    if (p.lead !== leader) {
      p.lead = leader
      p.progress = 0
    }
    p.progress += elapsed
    if (p.progress + 1e-8 >= towerSeconds) {
      p.owner = leader
      resetLead(p)
    }
  }

  private write(armies: Player[][], elapsed: number) {
    const s = this.state
    const [west, center, east] = s.points
    const owner = west.owner
    if (!owner || east.owner !== owner || center.owner === owner) return this.stopWriting()
    const candidates = armies[s.sides.findIndex((t) => t.id === owner)].filter((p) =>
      inside(p, 0, siegeRadius),
    )
    const writer = candidates.find((p) => p.body.id === s.writer) ?? candidates[0]
    if (!writer) return this.stopWriting()
    if (s.writer !== writer.body.id || center.lead !== owner) {
      s.writer = writer.body.id
      s.writerName = writer.body.name
      center.lead = owner
      center.progress = 0
      return
    }
    center.progress += elapsed
    if (center.progress + 1e-8 >= writeSeconds) {
      center.owner = owner
      this.stopWriting()
      for (const team of armies)
        for (const p of team) tell(p, '[부트 성채] ' + writer.body.name + ' 님이 부트 레코드를 교체했습니다.')
    }
  }

  tick(
    players: Map<string, Player>,
    guilds: Map<string, GuildRef>,
    now: number,
    holder?: GuildRef,
    priority: string[] = [],
  ) {
    const s = this.state
    const field = new Map<string, Fighter>()
    for (const [id, player] of players) {
      const guild = guilds.get(id)
      if (guild && player.online && player.body.zone === 17) field.set(id, { player, guild })
    }
    this.enroll(field, now, holder, priority)
    const stage = stageAt(now - s.start)
    let elapsed = this.last === undefined ? 0 : (now - this.last) / 1000
    this.last = now
    if (elapsed > 1.5 || elapsed < 0) {
      this.pause()
      elapsed = 0
    }
    if (stage !== s.stage) {
      const keepTowers = s.stage === 'towers' && stage === 'record'
      s.stage = stage
      elapsed = 0
      if (!keepTowers) s.points = clearPoints()
      else s.points[1] = clearPoint()
      if (stage === 'towers' || stage === 'record') s.gate = true
    }
    if (stage === 'ready') return
    this.respawn(field, now)
    const armies = s.sides.map((t) =>
      t.seats.flatMap((slot) => {
        if (slot.away !== undefined) return []
        const p = field.get(slot.id)!.player
        return p.body.hp > 0 ? [p] : []
      }),
    )
    this.defend(armies[1] ?? [], now)
    s.supply = (s.supply ?? []).filter((slot) => slot.until > now)
    for (const team of armies)
      for (const p of team) {
        const b = p.body
        if (
          Math.hypot(b.x, b.z + 12) > 2.5 ||
          s.supply.some((slot) => slot.id === b.id) ||
          (b.hp === b.maxHp && b.mp === b.maxMp)
        )
          continue
        b.hp = Math.min(b.maxHp, b.hp + Math.ceil(b.maxHp * 0.25))
        b.mp = Math.min(b.maxMp, b.mp + Math.ceil(b.maxMp * 0.25))
        s.supply.push({ id: b.id, until: now + minute })
        tell(p, '[부트 성채] 내성 보급소 · 체력과 마력 25% 회복')
      }
    if (stage === 'fuses') {
      const challenger = s.sides[1]
      const holds = () =>
        !!challenger && s.points.filter((p) => p.owner === challenger.id).length >= 2 && armies[1].length > 0
      const previous = holds()
      for (const i of siegeXs.keys()) this.capture(i, armies, elapsed)
      if (!s.gate) {
        s.held = previous && holds() ? s.held + elapsed : 0
        if (s.held + 1e-8 >= fuseHoldSeconds) {
          s.gate = true
          s.held = fuseHoldSeconds
          for (const p of armies[1]) {
            const b = p.body
            b.hp = Math.min(b.maxHp, b.hp + Math.ceil(b.maxHp * 0.3))
            b.mp = Math.min(b.maxMp, b.mp + Math.ceil(b.maxMp * 0.3))
            tell(p, '[부트 성채] 정문 개방 · 도전군 보급으로 체력과 마력을 30% 회복했습니다.')
          }
        }
      }
    } else {
      this.capture(0, armies, elapsed)
      this.capture(2, armies, elapsed)
      if (stage === 'record') this.write(armies, elapsed)
    }
  }

  result() {
    const s = this.state
    const [defender, challenger] = s.sides
    if (!defender || s.stage === 'ready') return undefined
    if (!challenger) return { summary: '정규전 · 방어 훈련 · ' + defender.name }
    const winner = s.points[1].owner === challenger.id && s.stage === 'record' ? challenger : defender
    if (s.mercenary && winner === defender) return { summary: '정규전 · 용병단 수비 성공 · 성채 중립' }
    return {
      summary: '정규전 · ' + (winner === defender ? '수비' : '도전') + ' 승리 · ' + winner.name,
      holder: { ...ref(winner), at: s.start + formalDuration },
    }
  }
}
