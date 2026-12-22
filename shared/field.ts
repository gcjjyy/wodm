import type { Point, Self } from './protocol.js'
export type Stats = readonly number[]
export const attributes = [
  ['체력', '최대 HP +1.5%'],
  ['집중', 'MP +3 · 휴식 중 5초마다 MP +1'],
  ['정밀', '방어 관통 0.6% · 치명타 0.3%'],
  ['출력', '위력 +0.8%'],
  ['기동', '이동 속도 +0.5%'],
]
export const dyes = ['남동석', '주홍', '비취', '황동', '자수정', '백은']
export const dyeColors = [0x276ba1, 0xac3825, 0x258575, 0xbb8631, 0x704990, 0xccc7ba]
export const zeroStats = [0, 0, 0, 0, 0]
export const passives = [
  ['겹판', '전열 유지', 'armor', 'life'],
  ['정조준', '사뿐걸음', 'aim', 'speed'],
  ['임시 메모리', '고압 회로', 'mana', 'power'],
  ['응급 처치', '영구 저장', 'heal', 'mana'],
  ['잠행', '급소 분석', 'speed', 'aim'],
  ['광기', '생존 본능', 'power', 'life'],
  ['여운', '행군가', 'heal', 'speed'],
  ['이중 장갑', '교정 렌즈', 'armor', 'aim'],
  ['영혼의 샘', '금지된 지식', 'mana', 'heal'],
  ['군마의 심장', '장창 숙련', 'life', 'power'],
]
export const passiveText: Record<string, string> = {
  armor: '방어 +8',
  life: '최대 HP +5%',
  aim: '치명타 +5%',
  speed: '이동 속도 +4%',
  mana: '최대 MP +16',
  power: '위력 +5%',
  heal: '받는 회복 +12%',
}
export function has(b: Self, effect: string) {
  const data = passives[b.job]
  return !!data && ((b.level >= 7 && data[2] === effect) || (b.level >= 30 && data[3] === effect))
}
export function growth(b: Self, stats: Stats = b.field?.stats ?? zeroStats, level = b.level) {
  const forLevel = level === b.level ? b : { ...b, level }
  return {
    hp: Math.round(
      (b.field?.baseHp ?? b.maxHp) * (1 + stats[0] * 0.015 + (has(forLevel, 'life') ? 0.05 : 0)),
    ),
    mp: (b.field?.baseMp ?? b.maxMp) + 3 * stats[1] + (has(forLevel, 'mana') ? 16 : 0),
    power: 1 + 0.008 * stats[3] + (has(forLevel, 'power') ? 0.05 : 0),
    armor: has(forLevel, 'armor') ? 8 : 0,
    speed: 1 + 0.005 * stats[4] + (has(forLevel, 'speed') ? 0.04 : 0),
    heal: has(forLevel, 'heal') ? 0.12 : 0,
    crit: stats[2] * 0.003 + (has(forLevel, 'aim') ? 0.05 : 0),
    pierce: stats[2] * 0.006,
  }
}
export const respecPrice = (b: Self, stats: Stats) =>
  b.level > 20 && stats.some((n, i) => n < (b.field?.stats?.[i] ?? 0)) ? 500 : 0
export const statPoints = (level: number) => Math.min(20, Math.floor(level / 5) * 2)
export type Channel = { op: 'rescue' | 'return'; id: string; until: number }
export interface FieldState {
  fragments?: number
  restedUntil?: number
  camp?: import('./camp').CampState
  legacyLevel?: number
  rank?: number
  practiceHits?: number
  routes?: number
  stats?: Stats
  baseHp?: number
  baseMp?: number
  kits?: number
  disks?: number
  channel?: Channel
  blocked?: string[]
  practice?: number
  best?: number[]
  terminal?: number
  visited?: number
  mentor?: boolean
  seals?: number
  lastLoss?: string
}
export const reasons = ['욕설·괴롭힘', '거래 사기', '비정상 플레이', '광고·도배']
export const channels = ['지역', '거래', '모집']
export type FieldCmd = { type: 'field' } & (
  | { op: 'road' | 'express'; zone: number }
  | { op: 'booth'; slot: number }
  | { op: 'inspect'; zone: number; step: number }
  | { op: 'decode' | 'rest'; zone: number }
  | { op: 'frontier'; zone: number }
  | { op: 'graduate' }
  | { op: 'enlist' | 'collect'; zone: number }
  | { op: 'supply'; zone: number; shift: number }
  | { op: 'stats'; stats: Stats }
  | {
      op:
        | 'kit'
        | 'disk'
        | 'return'
        | 'cancel'
        | 'exit'
        | 'terminal'
        | 'rise'
        | 'mentor'
        | 'groupTrial'
        | 'leaveTrial'
        | 'unlist'
    }
  | { op: 'practice' | 'dye' | 'badge'; index: number }
  | { op: 'block' | 'rescue' | 'follow' | 'duel' | 'acceptDuel'; id: string }
  | { op: 'report'; id: string; index: number }
  | { op: 'whisper'; text: string; id: string }
  | { op: 'say' | 'post'; text: string; index: number }
)
export function validField(c: any): c is FieldCmd {
  if (c?.type !== 'field') return false
  const id = typeof c.id === 'string' && c.id.length > 0 && c.id.length <= 80
  const index = (n: number) => Number.isInteger(c.index) && c.index >= 0 && c.index < n
  const text =
    typeof c.text === 'string' &&
    !!c.text.trim() &&
    c.text.length <= 90 &&
    !/[\p{C}\u2028\u2029]/u.test(c.text)
  switch (c.op) {
    case 'decode':
    case 'rest':
      return Number.isInteger(c.zone) && c.zone >= 1 && c.zone <= 8
    case 'booth':
      return c.slot === 1 || c.slot === 2
    case 'inspect':
      return (
        Number.isInteger(c.zone) &&
        c.zone >= 1 &&
        c.zone <= 8 &&
        Number.isInteger(c.step) &&
        c.step >= 0 &&
        c.step < 6
      )
    case 'enlist':
    case 'collect':
    case 'supply':
      return (
        Number.isInteger(c.zone) &&
        c.zone >= 1 &&
        c.zone <= 8 &&
        (c.op !== 'supply' || c.shift === 0 || c.shift === 1)
      )
    case 'frontier':
      return Number.isInteger(c.zone) && c.zone >= 3 && c.zone <= 8
    case 'graduate':
      return true
    case 'road':
    case 'express':
      return Number.isInteger(c.zone) && c.zone >= 0 && c.zone <= 16
    case 'stats':
      return (
        Array.isArray(c.stats) &&
        c.stats.length === 5 &&
        c.stats.every((n: number) => Number.isInteger(n) && n >= 0 && n <= 10)
      )
    case 'kit':
    case 'disk':
    case 'return':
    case 'cancel':
    case 'exit':
    case 'terminal':
    case 'rise':
    case 'mentor':
    case 'groupTrial':
    case 'leaveTrial':
    case 'unlist':
      return true
    case 'practice':
      return index(8)
    case 'badge':
      return index(13)
    case 'dye':
      return index(dyes.length)
    case 'rescue':
    case 'block':
    case 'follow':
    case 'duel':
    case 'acceptDuel':
      return id
    case 'whisper':
      return id && text
    case 'report':
      return id && index(reasons.length)
    case 'post':
      return index(18) && text
    case 'say':
      return index(channels.length) && text
    default:
      return false
  }
}
export type DeskView = {
  posts: { id: string; name: string; zone: number; text: string; until: number }[]
  duel: null | { id: string; name: string; until: number; active: boolean }
  trial: string[]
  news: string
  boost: number
  muted: number
  bosses: number[]
}
export type Shape = 'fan' | 'line' | 'blast' | 'ring' | 'cross' | 'split' | 'safe' | 'echo'
export type Hazard = Point & {
  shape: Shape
  angle: number
  until: number
  start: number
  beat: number
  name: string
  tip: string
  radius: number
}
export const moves: [Shape, string, string, number][] = [
  ['fan', '판독 바늘', '부리 뒤로 돌거나 옆으로 피하세요', 6],
  ['line', '풀무의 불길', '흡입 뒤 양옆으로 피하세요', 9],
  ['ring', '닻줄 휘두르기', '뱃사공에게 바짝 붙으세요', 7],
  ['split', '한 손 지휘', '밝아진 반쪽 무대를 벗어나세요', 8],
  ['echo', '재단대의 메아리', '반복되는 원에서 벗어나세요', 3.1],
  ['safe', '지각 섬광', '푸른 균열 안으로 들어가세요', 2.4],
  ['cross', '해와 달의 교차', '대각선 빈 곳으로 피하세요', 8],
  ['blast', '이름판 충격', '표식에서 멀어지세요', 4.3],
]
export function pattern(index: number, boss: Point, target: Point, beat: number, now: number): Hazard {
  const [shape, name, tip, radius] = moves[index]
  const dx = target.x - boss.x,
    dz = target.z - boss.z
  const pos =
    shape === 'blast' || shape === 'echo'
      ? target
      : shape === 'safe'
        ? { x: Math.max(-17, Math.min(17, target.x + (beat % 2 ? 3 : -3))), z: target.z }
        : boss
  const angle =
    shape === 'cross' ? (beat * Math.PI) / 4 : shape === 'split' ? (beat % 2) * Math.PI : Math.atan2(dx, dz)
  return {
    x: pos.x,
    z: pos.z,
    shape,
    name,
    tip,
    radius,
    angle,
    beat,
    until: now + (shape === 'safe' ? 3000 : shape === 'echo' && beat % 2 ? 1350 : 2200),
    start: now,
  }
}
export function danger(h: Hazard, p: Point) {
  const x = p.x - h.x,
    z = p.z - h.z,
    r = Math.hypot(x, z),
    along = x * Math.sin(h.angle) + z * Math.cos(h.angle),
    side = Math.abs(x * Math.cos(h.angle) - z * Math.sin(h.angle))
  if (h.shape === 'safe') return r > h.radius && r <= 11
  if (h.shape === 'line') return side <= 1.65 && along >= 0 && along <= h.radius
  if (r > h.radius) return false
  switch (h.shape) {
    case 'ring':
      return r >= 2.5
    case 'split':
      return along >= 0
    case 'fan':
      return along >= r * 0.5
    case 'cross':
      return Math.abs(along) <= 1.2 || side <= 1.2
    default:
      return true
  }
}
