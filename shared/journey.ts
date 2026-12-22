import type { Self, Point } from './protocol.js'
import { borders } from './continent.js'
import { zones, isPvP } from './catalog.js'
import { distance } from './physics.js'
export function roads(zone: number, week: number, now: number) {
  const out: (Point & { zone: number; name: string })[] = []
  function link(a: number, b: number, x: number, z: number, title: string) {
    if (zone !== a && zone !== b) return
    const to = zone === a ? b : a
    out.push({
      zone: to,
      x: zone === a ? x : -x,
      z,
      name: title + ' · ' + zones[to] + (isPvP(to) ? ' ⚔' : ''),
    })
  }
  for (const e of borders[zone] ?? []) {
    out.push({
      zone: e.to,
      x: e.x - e.dx * 3,
      z: e.z - e.dz * 3,
      name: e.dir + '쪽 길 · ' + zones[e.to] + (isPvP(e.to) ? ' ⚔' : ''),
    })
  }
  for (let i = 1; i <= 8; i++) link(i, i + 8, 0, -18, '계단')
  if (week === 0) link(4, 6, 14, -12, '점검로')
  if (week === 1) link(4, 13, 14, -12, '승강기')
  if (week === 2) link(6, 15, 14, -12, '샛문')
  const k = new Date(now + 32400000)
  if (k.getUTCDay() === 6 && k.getUTCHours() === 21 && k.getUTCMinutes() < 40) link(3, 7, 14, -12, '운반교')
  return out
}
export const nearRoad = (b: Self, week: number, now: number) =>
  roads(b.zone, week, now).find((r) => distance(r, b) <= 2.5)
export const titles = [
  '탄흔 수집가',
  '바람의 눈',
  '일괄 처리자',
  '생명의 기록자',
  '그림자 재단사',
  '불꽃 심장',
  '여덟째 음',
  '정밀 설계자',
  '망자의 등불',
  '유성의 기수',
]
export const lessons = [
  ['철벽 수리', '방어 상태에서 적의 타격 막기', '방어 중 피해 15% 추가 감소'],
  ['사선 교정', '8m 밖에서 사격 적중', '8m 밖에서 피해 +15%'],
  ['다중 명령', '광역 공격 적중', '광역 피해 +18%'],
  ['사라진 맥박', '자신 또는 동료의 HP를 실제로 회복', '회복 기술 위력 +25%'],
  ['접힌 칼끝', '돌진 기술 적중', '돌진 피해 +25%'],
  ['붉은 회로', '체력 70% 이하에서 공격 적중', '체력 70% 이하 피해 +20%'],
  ['행진의 박자', '가속 상태에서 공격 적중', '가속 중 피해 +18%'],
  ['유도 신호', '광역 공격 적중', '광역 공격 반경 +2m'],
  ['잊힌 영혼', '흡수 기술 적중', '흡수 피해 +20%'],
  ['선봉의 깃발', '돌진 기술 적중', '돌진 후 2초간 방어'],
]
export const ranks = [10, 20, 30, 40, 50]
export const master = (b: Self) => (b.field?.rank ?? 0) > 0
export const goal = (rank: number) => 5 + rank * 3
export function multiplier(b: Self, kind: string, d: number, now: number, haste: number) {
  if (!master(b)) return 1
  return (
    [
      1,
      d >= 8 ? 1.15 : 1,
      kind === 'aoe' ? 1.18 : 1,
      1,
      kind === 'blink' ? 1.25 : 1,
      b.hp <= b.maxHp * 0.7 ? 1.2 : 1,
      haste > now ? 1.18 : 1,
      1,
      kind === 'drain' ? 1.2 : 1,
      1,
    ][b.job] *
    (1 + 0.03 * ((b.field?.rank ?? 1) - 1))
  )
}
