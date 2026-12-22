import {
  nextDuty,
  campTasks,
  booth,
  bazaar,
  campState,
  campGoal,
  campPay,
  atCamp,
  canCamp,
  campNames,
  provisions,
  nightWatch,
} from '../shared/camp.js'
import { distance } from '../shared/physics.js'
import type { Player } from './simActors.js'
import { tell } from './simTrade.js'
import { blankGear } from '../shared/gear.js'
export function campAction(
  p: Player,
  now: number,
  op: 'enlist' | 'collect' | 'supply',
  zone: number,
  shift?: number,
) {
  const b = p.body
  if (!p.online || !b.hp || b.zone !== zone || !atCamp(b)) return
  const s = campState(b, now),
    i = zone - 1,
    hits = s.hits.slice(),
    f = (b.field ??= {})
  if (op === 'supply') {
    const rate = provisions(now)
    if (shift !== Number(nightWatch(now)) || b.credits < rate.price || s.orders & (1 << i)) return
    b.credits -= rate.price
    b.potions += rate.amount
    f.camp = { ...s, orders: s.orders | (1 << i) }
    return tell(p, rate.label + ' · 앰풀 +' + rate.amount)
  }
  if (op === 'enlist' && hits[i] === -1) {
    hits[i] = 0
    tell(p, campNames[i] + ' · ' + campTasks[i])
  } else if (op === 'collect' && hits[i] === campGoal(zone)) {
    hits[i] = -2
    const gear = b.gear ?? blankGear(),
      fragments = gear.fragments?.slice() ?? Array(8).fill(0)
    fragments[i]++
    b.gear = { ...gear, fragments }
    b.credits += campPay(zone)
    tell(p, campNames[i] + ' 완료 · 복원 조각 1개 · +' + campPay(zone) + ' Cr')
  } else return
  f.camp = { ...s, hits }
}
export function buyAtBooth(p: Player, now: number, slot: number) {
  const b = p.body,
    rate = bazaar(now),
    s = campState(b, now)
  if (
    !p.online ||
    !b.hp ||
    b.zone !== 0 ||
    distance(b, booth) > 3 ||
    !rate.slot ||
    slot !== rate.slot ||
    b.credits < rate.price ||
    (s.bought ?? 0) & slot
  )
    return
  b.credits -= rate.price
  if (slot === 1) b.ore += 3
  else b.potions += 5
  ;(b.field ??= {}).camp = { ...s, bought: (s.bought ?? 0) | slot }
  tell(p, '시간제 노점 · ' + rate.label + ' 구매')
}
export function campKill(p: Player, zone: number, now: number) {
  advanceDuty(p, zone, now, 'kill')
}
export function advanceDuty(
  p: Player,
  zone: number,
  now: number,
  event: 'kill' | 'deliver' | 'visit',
  step?: number,
) {
  const b = p.body
  if (!canCamp(zone) || zone !== b.zone || !b.hp || !p.online || !b.field?.camp) return
  const s = campState(b, now),
    i = zone - 1
  const stage = nextDuty(b, now)
  if (!stage || stage.kind !== event) return
  if (stage.kind === 'visit' && (step !== s.hits[i] || distance(b, stage) > 2.5)) return
  const hits = s.hits.slice()
  if (++hits[i] === campGoal(zone)) tell(p, campNames[i] + ' · 지도(M)에서 야영지를 찾아 보상을 받으세요.')
  b.field.camp = { ...s, hits }
}
