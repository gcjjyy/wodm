export const hour = 3600_000,
  day = hour * 24
const epoch = Date.UTC(2026, 11, 20, 20) // Monday, 05:00 KST
const mod = (a: number, n: number) => ((a % n) + n) % n

/** Server time in milliseconds. Shifting by nine hours keeps the host time zone irrelevant. */
export function calendar(now: number) {
  const kst = now + 9 * hour,
    date = new Date(kst)
  const midnight = Math.floor(kst / day) * day - 9 * hour
  const h = date.getUTCHours(),
    dow = date.getUTCDay(),
    slot = Math.floor(kst / (3 * hour))
  const start = slot * 3 * hour - 9 * hour
  const week = Math.floor((now - epoch) / (7 * day)),
    season = Math.floor(week / 12)
  const moonStart = midnight + (h >= 22 ? 22 : 14) * hour
  return {
    day: Math.floor((now + 4 * hour) / day),
    hour: h,
    dow,
    season,
    week: mod(week, 12) + 1,
    seasonEnds: epoch + (season + 1) * 84 * day,
    slot,
    start,
    zone: 1 + mod(slot + Math.floor(slot / 8), 8),
    alarm: now < start + 300000,
    eclipse: (dow === 0 || dow === 3) && (h === 14 || h === 22),
    moonStart,
    beat: mod(Math.floor(moonStart / hour), 3),
    night: dow === 5 && h >= 20 && h < 23,
    marketStart: midnight + 20 * hour,
  }
}

export const weekdays = ['일', '월', '화', '수', '목', '금', '토']
export const dailyNames = ['조사', '채집', '구조']
export const resources = [
  '자분 씨앗',
  '작업대 환풍구',
  '철사 더미',
  '박막 광맥',
  '제본대',
  '폐석 광맥',
  '종루 광맥',
  '보존대',
]
export const sounds = [
  '부팅음',
  '풀무의 숨',
  '닻사슬',
  '빈 박자',
  '책장 넘김',
  '금 간 유리',
  '새벽종',
  '마지막 서명',
]
export const souvenirs = [
  '청색 디스켓',
  '접지 나사',
  '빈 명패',
  '작은 간판',
  '달의 초침',
  '구조 호루라기',
  '은빛 쪽지',
  '축음기 바늘',
  '압인 도장',
]
export const greetings = [
  '함께 찾은 소리가 여기 남았어요.',
  '다음 수송 때 중앙홀에서 만나요.',
  '곁을 지켜 줘서 고마워요.',
  '야간 박물관에서 또 봐요.',
]
export const signs = ['등불 여관', '철제 활자점', '초승달 공방']
export const dyes = ['청록', '호박', '자수정']
export const demos = [
  ['기사', '적의 강공격 표시가 보인다.', '방패를 든다', '검을 던진다', '공격을 멈춘다'],
  ['사수', '빠르게 달려오는 적을 묶으려면?', '근거리 돌진', '그물을 발사', '공중 사격'],
  ['술사', '적이 한꺼번에 몰릴 때는?', '한 명만 추적', '달려들기', '범위 명령'],
  ['복원사', '생명력이 떨어졌다.', '등불로 복원', '마나를 버림', '장비를 벗음'],
  ['잠행꾼', '중무장한 적의 빈틈은?', '정면 승부', '옆으로 파고들기', '제자리 엄호'],
]
export const stations = [
  { x: -4, z: 9 },
  { x: 5, z: 9 },
  { x: -6, z: 2 },
  { x: 6, z: -3 },
]
export const clockZones = [1, 2, 4]
export const inReach = (point: { x: number; z: number }, index: number) =>
  Math.hypot(point.x - stations[index].x, point.z - stations[index].z) <= 3
export interface Postcard {
  from: string
  sound: number
  message: number
  sent: number
}
export interface LetterBoard {
  until: number
  round: number
  mask: number
  file: number
  drawer: number
  votes: number[]
  winner?: string
}
export interface SeasonState {
  day: number
  tickets: number
  task: number
  progress: number
  checks: number
  boxes: number
  rep: number
  regrow: number[]
  surveyed: number
  sounds: number
  souvenirs: number
  rubbings: number
  demos: number
  wind: boolean
  inbox: Postcard[]
  postAt: number
  away: number
  lastSeen: number
  lastExhibit: number
  exhibits: number
  pigment: number
  sky: boolean
  hidden?: number
  designs: number
  paint: number
  companion: boolean
  stall?: number
  order?: number
  ordered?: number
  mailbox: boolean
  paper: number
  stamp?: number
  fragments: number[]
  pity: number[]
  prints: number
  season: number
  late: boolean
  score: number
  consent: boolean
  rescued: number
}
export type FestivalView = ReturnType<typeof calendar> & {
  switches: number
  harvestUntil: number
  clocks: number
  alignedUntil: number
  votes: number[]
  voted: number
  letter?: LetterBoard
  donors: string[]
  helpers: { name: string; count: number }[]
  records: string[]
}
export type SeasonCmd = { type: 'season' } & (
  | {
      op:
        | 'survey'
        | 'gather'
        | 'claim'
        | 'open'
        | 'wind'
        | 'record'
        | 'hidden'
        | 'read'
        | 'consent'
        | 'start'
        | 'order'
    }
  | { op: 'choose' | 'switch' | 'clock' | 'vote' | 'dye' | 'dummy' | 'print' | 'pin' | 'wear'; index: number }
  | { op: 'demo' | 'letter'; index: number; choice: number }
  | { op: 'send'; index: number; choice: number; to: string }
)
const indexOf = (v: unknown, n: number) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n
export function validSeason(input: unknown): input is SeasonCmd {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false
  const { type, op, index, choice, to } = input as Record<string, unknown>
  if (type !== 'season' || typeof op !== 'string') return false
  switch (op) {
    case 'survey':
    case 'gather':
    case 'claim':
    case 'open':
    case 'wind':
    case 'record':
    case 'hidden':
    case 'read':
    case 'consent':
    case 'start':
    case 'order':
      return true
    case 'choose':
    case 'switch':
    case 'clock':
    case 'vote':
    case 'dye':
    case 'pin':
    case 'wear':
      return indexOf(index, 3)
    case 'dummy':
      return indexOf(index, 2)
    case 'print':
      return indexOf(index, 8)
    case 'demo':
      return indexOf(index, 5) && indexOf(choice, 3)
    case 'letter':
      return indexOf(index, 4) && indexOf(choice, 3)
    case 'send':
      return (
        indexOf(index, 8) && indexOf(choice, 4) && typeof to === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(to)
      )
    default:
      return false
  }
}
export function seasonPoints(zone: number, f: FestivalView) {
  if (zone < 1 || zone > 8) return []
  const points = [{ id: 'gather', name: resources[zone - 1], ...stations[0] }]
  if (zone === 1)
    for (let i = 0; i < 2; i++)
      points.push({ id: 'dummy' + i, name: '구조 인형 ' + (i + 1), ...stations[i + 1] })
  if (f.zone === zone && f.alarm && !f.harvestUntil) {
    for (let i = 0; i < 3; i++)
      if (!(f.switches & (1 << i)))
        points.push({ id: 'switch' + i, name: '비상 스위치 ' + (i + 1), ...stations[i + 1] })
  }
  return points
}
