import { randomUUID } from 'node:crypto'
import {
  escortDistance,
  escortWindow,
  escortSeconds,
  validEscort,
  type EscortCmd,
  type EscortView,
} from '../shared/escort.js'
import { distance } from './simMath.js'
import type { Player } from './simActors.js'
import { tell } from './simTrade.js'

type Players = Map<string, Player>
type Span = [from: number, to: number]
interface Contract {
  id: string
  carrier: string
  guard: string
  fee: number
  active: boolean
  expires: number
  checked: number
  near: Span[]
}

const present = (p?: Player): p is Player => !!p?.online && p.body.hp > 0 && p.body.zone === 3
const range = (carrier: Player, guard: Player) => distance(carrier.body, guard.body)
const observed = (c: Contract, now: number) =>
  c.near.reduce(
    (ms, [start, end]) => ms + Math.max(0, Math.min(end, now) - Math.max(start, now - escortWindow * 1000)),
    0,
  )
const canPay = (c: Contract, p: Player, q: Player, now: number) =>
  c.active &&
  now < c.expires &&
  present(p) &&
  present(q) &&
  range(p, q) <= escortDistance &&
  observed(c, now) >= escortSeconds * 1000

/** A signed fee has exactly one owner: the contract. Settlement consumes its
 * live entry first, before any credits are returned or paid. */
export class Escorts {
  private contracts = new Map<string, Contract>()
  private clock = 0

  constructor(saved?: Contract[] | null) {
    for (const c of saved ?? []) {
      this.contracts.set(c.carrier, structuredClone(c))
      this.clock = Math.max(this.clock, c.checked)
    }
  }
  save(): Contract[] {
    return structuredClone([...this.contracts.values()])
  }
  private lookup(id: string) {
    return this.contracts.get(id) ?? [...this.contracts.values()].find((c) => c.guard === id)
  }

  view(id: string, players: Players, now: number): EscortView {
    const c = this.lookup(id)
    if (!c) return null
    const carrier = players.get(c.carrier),
      guard = players.get(c.guard)
    if (!carrier || !guard) return null
    return {
      id: c.id,
      carrier: c.carrier,
      guard: c.guard,
      carrierName: carrier.body.name,
      guardName: guard.body.name,
      fee: c.fee,
      active: c.active,
      expires: c.expires,
      distance: range(carrier, guard),
      nearSeconds: Math.floor(observed(c, now) / 1000),
      eligible: canPay(c, carrier, guard, now),
    }
  }

  private settle(c: Contract, players: Players, paid: boolean, reason: string) {
    const p = players.get(c.carrier),
      q = players.get(c.guard)
    if (!p || this.contracts.get(c.carrier) !== c) return
    this.contracts.delete(c.carrier)
    const receiver = paid && q ? q : p
    receiver.body.credits += c.fee
    const msg =
      '[호위] ' +
      reason +
      ' · ' +
      receiver.body.name +
      ' 님에게 ' +
      c.fee +
      ' 크레딧 ' +
      (paid ? '지급' : '반환')
    tell(p, msg)
    if (q) tell(q, msg)
  }

  act(id: string, cmd: EscortCmd, players: Players, now: number) {
    if (!validEscort(cmd)) return
    this.tick(players, now)
    const p = players.get(id)
    if (!present(p)) return
    const existing = this.lookup(id)
    if (cmd.op === 'offer') {
      if (!p.body.carrying) return tell(p, '[호위] 청색 디스켓을 든 수장원만 의뢰할 수 있습니다.')
      const q = players.get(cmd.guard)
      if (!present(q) || q === p || q.body.carrying || range(p, q) > escortDistance)
        return tell(p, '[호위] 사슬 늪에서 25m 이내의 호위자를 선택하세요.')
      if (existing || this.lookup(cmd.guard)) return tell(p, '[호위] 진행 중인 호위 계약이 있습니다.')
      if (p.body.credits < cmd.fee) return tell(p, '[호위] 호위비를 맡길 크레딧이 부족합니다.')
      const c: Contract = {
        id: randomUUID(),
        carrier: id,
        guard: cmd.guard,
        fee: cmd.fee,
        active: false,
        expires: now + 60_000,
        checked: now,
        near: [],
      }
      p.body.credits -= c.fee
      this.contracts.set(id, c)
      tell(p, '[호위] ' + cmd.fee + ' 크레딧을 맡겼습니다. ' + q.body.name + ' 님의 수락을 기다립니다.')
      tell(
        q,
        '[호위] ' +
          p.body.name +
          ' 님이 ' +
          cmd.fee +
          ' 크레딧에 호위를 요청했습니다. 60초 이내에 응답하세요.',
      )
      return
    }
    if (!existing || existing.id !== cmd.id) return
    if (cmd.op === 'cancel') {
      if (existing.active && existing.carrier === id)
        return tell(p, '[호위] 이미 수락한 호위 계약은 운반자가 취소할 수 없습니다.')
      return this.settle(existing, players, false, '계약 취소')
    }
    if (existing.active || existing.guard !== id) return
    const carrier = players.get(existing.carrier)
    if (!present(carrier) || range(carrier, p) > escortDistance)
      return tell(p, '[호위] 운반자와 25m 안에서 계약을 수락하세요.')
    existing.active = true
    existing.expires = now + 900_000
    existing.checked = now
    for (const party of [carrier, p])
      tell(party, '[호위] 계약 성립 · 검수 직전 60초 중 40초 이상 25m 안에서 동행하세요.')
  }

  tick(players: Players, now: number) {
    if (now < this.clock) return
    this.clock = now
    for (const c of this.contracts.values()) {
      const p = players.get(c.carrier),
        q = players.get(c.guard)
      if (!present(p) || !present(q) || !p.body.carrying || q.body.carrying) {
        this.settle(c, players, false, '운반 중단 또는 계약자 이탈')
        continue
      }
      if (now >= c.expires) {
        this.settle(c, players, false, c.active ? '호위 계약 만료' : '수락 시간 만료')
        continue
      }
      if (!c.active || now <= c.checked) continue
      // Track contiguous observed intervals. Never grant unattended time
      // after a process pause or a delayed restore.
      while (c.near.length && c.near[0][1] <= now - escortWindow * 1000) c.near.shift()
      if (now - c.checked <= 1000 && range(p, q) <= escortDistance) {
        const recent = c.near.at(-1)
        if (recent?.[1] === c.checked) recent[1] = now
        else c.near.push([c.checked, now])
      }
      c.checked = now
    }
  }

  // Called by World at validated disk delivery or drop. Carrying may already
  // have been cleared by the world; the current zone, health and proximity
  // must still be valid at this exact transition.
  finish(carrierId: string, players: Players, success: boolean) {
    const c = this.contracts.get(carrierId)
    if (!c) return
    const p = players.get(carrierId),
      q = players.get(c.guard)
    const paid = success && !!p && !!q && canPay(c, p, q, this.clock)
    this.settle(c, players, paid, paid ? '검수 완료' : success ? '검수 시 호위 조건 미충족' : '디스켓 분실')
  }

  betray(attacker: string, victim: string, players: Players): boolean {
    const c = this.lookup(attacker)
    if (!c || attacker === victim || !(c.carrier === victim || c.guard === victim)) return false
    const betrayal = c.active && c.guard === attacker
    this.settle(c, players, false, betrayal ? '호위자가 운반자를 공격했습니다' : '계약 당사자 간 교전')
    return betrayal
  }
}
