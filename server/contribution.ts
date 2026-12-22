import type { Mob, Player } from './simActors.js'
import { tell } from './simTrade.js'
import { blankGear } from '../shared/gear.js'
import { distance } from '../shared/physics.js'

type Entry = { points: number[]; first: number; last: number }
const battles = new WeakMap<Mob, Map<Player, Entry>>()
export function resetBattle(m: Mob) {
  battles.delete(m)
}
export function contribute(m: Mob, p: Player, category: number, amount: number, now: number) {
  if (!m.body.boss || m.zone < 3 || m.zone > 16 || (m.zone - 1) % 8 < 2 || amount <= 0) return
  let records = battles.get(m)
  if (!records) {
    records = new Map()
    battles.set(m, records)
  }
  const e = records.get(p) ?? { points: [0, 0, 0, 0], first: now, last: now }
  e.points[category] += amount
  e.last = now
  records.set(p, e)
}
export function bonusDraw(m: Mob, now: number) {
  const rows = [...(battles.get(m) ?? [])].filter(
    ([p, e]) => p.online && p.body.zone === m.zone && distance(p.body, m.body) <= 30 && now - e.last <= 30000,
  )
  resetBattle(m)
  if (!rows.length) return
  const totals = [0, 1, 2, 3].map((i) => rows.reduce((s, [, e]) => s + e.points[i], 0))
  const weights = [40, 20, 20, 20].map((w, i) => (totals[i] ? w : 0))
  const total = weights.reduce((s, n) => s + n, 0)
  const minimum = Math.min(20000, (now - Math.min(...rows.map(([, e]) => e.first))) / 2)
  const pool = rows.filter(([p, e]) => {
    const share = weights.reduce((sum, w, i) => sum + (w * e.points[i]) / (totals[i] || 1), 0) / total
    const ok = share >= 0.02 && now - e.first >= minimum
    tell(p, '보스 기여 ' + (100 * share).toFixed(1) + '% · ' + (ok ? '추가 추첨 참여' : '추첨 조건 미달'))
    return ok
  })
  if (!pool.length) return
  const [winner] = pool[Math.floor(Math.random() * pool.length)]
  const state = (winner.body.gear ??= blankGear()),
    area = (m.zone - 1) % 8
  state.shards[area] += area >= 5 ? 3 : 2
  for (const [p] of rows)
    tell(p, m.body.name + ' 추가 추첨 · ' + winner.body.name + ' 도안 조각 +' + (area >= 5 ? 3 : 2))
  return winner
}
