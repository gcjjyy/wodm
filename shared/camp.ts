import type { Self } from './protocol.js'
import { distance } from './physics.js'
export const campSite = { x: 7, z: 12 }
export const canCamp = (zone: number) => zone >= 1 && zone <= 8
export const atCamp = (b: Self) => canCamp(b.zone) && distance(b, campSite) <= 3
export const campDay = (now: number) => Math.floor((now + 4 * 3600000) / 86400000)
import { nightWatch } from './town.js'
export { nightWatch }
export const campNames = [
  '새싹 초소',
  '불씨 대피소',
  '늪지 나루',
  '음차 정거장',
  '필사 천막',
  '검사소',
  '기억의 쉼터',
  '봉인 막사',
]
export const campPay = (zone: number) => 80 + 40 * zone
export type CampState = { day: number; hits: number[]; orders: number; bought?: number; revision?: number }
export function campState(b: Self, now: number): CampState {
  const state = b.field?.camp
  if (state?.day === campDay(now)) {
    if (state.revision === 1) return state
    return {
      ...state,
      revision: 1,
      hits: state.hits.map((n, i) =>
        n < 0 ? n : n >= 3 + Math.floor(i / 2) ? campGoal(i + 1) : Math.min(n, campGoal(i + 1) - 1),
      ),
    }
  }
  return { revision: 1, day: campDay(now), hits: Array(8).fill(-1), orders: 0 }
}
export const provisions = (now: number) =>
  nightWatch(now)
    ? { price: 60, amount: 6, label: '야간 보급상' }
    : { price: 30, amount: 3, label: '주간 보급상' }

type Stage =
  { kind: 'kill' | 'deliver'; name: string } | { kind: 'visit'; name: string; x: number; z: number }
const hunt = (count: number) =>
  Array.from({ length: count }, (): Stage => ({ kind: 'kill', name: '마물 처치' }))
const check = (name: string, x: number, z: number): Stage => ({ kind: 'visit', name, x, z })
export const duties: Stage[][] = [
  hunt(3),
  [
    check('서쪽 냉각 밸브 열기', -12, 7),
    check('북쪽 온도계 확인', -5, -12),
    check('동쪽 배기 밸브 열기', 12, -5),
  ],
  [{ kind: 'deliver', name: '청색 디스켓 반납' }],
  [check('공명통에서 첫 음 녹음', -13, -4), check('반대편 음차에서 소리 대조', 13, 6)],
  [check('젖은 원고 수거', -11, 4), ...hunt(2), check('건조대에 원고 놓기', 4, -10)],
  [...hunt(3), check('검사 결과 전송', -13, -12)],
  [check('옛 기억의 등불 켜기', 12, 2), check('이름의 등불 켜기', 0, -13), check('귀로의 등불 켜기', -12, 2)],
  [check('외곽 봉인 해제', -8, 10), ...hunt(4), check('중앙 봉인 복구', 0, -4)],
]
export const campTasks = [
  '부팅등을 갉는 마물 3마리를 몰아내세요.',
  '냉각 밸브를 열고 온도를 확인한 뒤 배기하세요.',
  '청색 디스켓을 찾아 남쪽 검수대에 반납하세요.',
  '두 곳에서 음차의 파형을 대조하세요.',
  '원고를 찾아 마물 둘을 처치한 뒤 건조대에 놓으세요.',
  '마물 셋을 처치한 뒤 검사 결과를 전송하세요.',
  '순례길을 따라 등불 세 개를 차례로 밝히세요.',
  '외곽 봉인을 풀고 마물 넷을 처치한 뒤 중앙 봉인을 복구하세요.',
]
export const campGoal = (zone: number) => duties[zone - 1].length
export function nextDuty(b: Self, now: number) {
  if (!canCamp(b.zone)) return
  const index = campState(b, now).hits[b.zone - 1]
  return duties[b.zone - 1][index]
}
export const booth = { x: -14, z: 12.5 }
export const bazaar = (now: number) => {
  const hour = Math.floor(now / 3600000 + 9) % 24
  const day = hour >= 6 && hour < 12,
    night = hour >= 18
  return {
    hour,
    slot: day ? 1 : night ? 2 : 0,
    price: day ? 36 : 45,
    label: day ? '광석 3개' : night ? '앰풀 5개' : '영업 준비 중',
    clock: new Date(now + 9 * 3600000).toISOString().slice(11, 16),
  }
}
