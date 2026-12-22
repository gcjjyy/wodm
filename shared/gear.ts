import type { Self } from './protocol.js'
import { jobs, races, type Skill } from './catalog.js'
import { forgeTable, type ForgeStep } from './forge.js'
import { hasExhibit, areas } from './expedition.js'

export const slotNames = [
  '주무기',
  '보조구',
  '머리',
  '몸',
  '장갑',
  '신발',
  '목걸이',
  '반지 Ⅰ',
  '반지 Ⅱ',
  '등짐',
]
export const grades = ['보급', '정비', '명장', '유산', '복원']
export const specialties = ['금속', '광학', '제본']
export const etchings = ['호박색 코일', '월광 렌즈', '금박 라벨']
export const mats = [
  '동박',
  '페라이트',
  '운모판',
  '자분 씨앗',
  '녹슨 연결핀',
  '공명 박막',
  '제본 금실',
  '금선',
  '흑유리',
  '수정진동자',
  '겹유리 렌즈',
  '백금 봉인',
  '수리 키트',
  '지도 핀',
  '무음 안감',
]
export type Bill = [number, number][]
export const gatherings: Bill[] = [
  [
    [0, 4],
    [3, 4],
    [1, 2],
  ],
  [
    [0, 8],
    [1, 4],
    [2, 2],
  ],
  [
    [4, 5],
    [0, 5],
    [2, 2],
  ],
  [
    [5, 4],
    [9, 4],
  ],
  [
    [6, 4],
    [7, 4],
  ],
  [
    [8, 3],
    [9, 4],
  ],
  [
    [10, 2],
    [5, 3],
  ],
  [
    [11, 1],
    [7, 4],
    [8, 3],
  ],
]
export const materialText = (bill: Bill) => bill.map(([i, n]) => mats[i] + ' ' + n).join(' · ')
export const supplies: {
  name: string
  cost: number
  bill: Bill
  count: number
  index: number
  purpose: string
}[] = [
  {
    name: '정비 퓨즈',
    cost: 30,
    bill: [
      [0, 4],
      [1, 2],
    ],
    count: 2,
    index: -1,
    purpose: '강화마다 1개 소모 · 시장과 공유',
  },
  {
    name: '수리 키트',
    cost: 60,
    bill: [
      [2, 1],
      [0, 2],
    ],
    count: 1,
    index: 12,
    purpose: '내구도 +25 또는 균열 수리',
  },
  { name: '붉은 앰풀', cost: 18, bill: [[3, 2]], count: 3, index: -2, purpose: '전투 중 생명력 회복' },
  {
    name: '지도 핀',
    cost: 0,
    bill: [
      [4, 1],
      [0, 1],
    ],
    count: 5,
    index: 13,
    purpose: '현장 채집 수확 2배 · 자동 사용',
  },
  {
    name: '무음 안감',
    cost: 300,
    bill: [
      [5, 3],
      [6, 2],
    ],
    count: 1,
    index: 14,
    purpose: '착용 중인 신발에 부착 · 이동 속도 +0.08',
  },
]
export type Spec = {
  name: string
  slot: number
  grade: number
  level: number
  jobs?: number[]
  region: number
  power: number
  armor: number
  family?: number
  base?: number
  cost: number
  bill: Bill
  specialty: number
  options: string[]
  effect?: string
}
export const catalogue: Spec[] = []
const pairs = [
  [0, 5],
  [1, 7],
  [2, 6],
  [3, 8],
  [4, 9],
]
const regions = [3, 2, 4, 6, 5]
const effects = [
  '보호·가속 재사용 −2초, 방어 −4',
  '광역 위력 +25%, 사거리 −2m',
  '타격 재사용 −2초, 위력 −12%',
  '회복·흡수 위력 +25%, 재사용 +2초',
  '돌진 거리 +2m, 재사용 +1초',
]
function add(name: string, slot: number, grade: number, region: number, style: number, family?: number) {
  const weapon = slot === 0,
    pack = slot === 9
  const rank = Math.min(grade, 2)
  const armor = slot >= 2 && slot <= 5
  const common = weapon ? [3, 7, 12] : [1, 2, 4]
  const focus = armor && style === 1
  const d: Spec = {
    name,
    slot,
    grade,
    region,
    level: [1, 4, 15, 25][grade],
    specialty: style,
    power: armor ? (focus ? rank + 1 : 0) : slot === 1 && style === 0 ? 0 : common[rank],
    armor: weapon
      ? 0
      : armor
        ? [3, 6, 10][rank] + (slot === 3 ? 3 : 0) + (style === 0 ? 2 : focus ? -2 : 0)
        : [2, 4, 6][rank],
    options:
      style === 0
        ? ['방어 +3', '위력 +2']
        : style === 1
          ? ['위력 +2', '회복 +3%']
          : ['이동 +0.08', '방어 +3'],
    cost: [0, 100, weapon ? 2000 : 950, 4000][grade],
    bill:
      grade === 3
        ? [
            [10, 2],
            [11, 1],
          ]
        : grade === 2
          ? weapon
            ? [
                [7, 4],
                [8, 3],
                [9, 4],
              ]
            : [
                [7, 2],
                [8, 2],
                [9, 2],
              ]
          : grade === 1
            ? [
                [0, 4],
                [1, 2],
              ]
            : [],
  }
  if (family !== undefined) {
    d.family = family
    d.jobs = pairs[family]
  }
  if (grade === 3) {
    d.base = catalogue.length - 1
    d.effect = pack ? '가방 +4칸, 기본 이동 속도 −3%' : effects[family!]
  }
  catalogue.push(d)
}
const weapons = [
  ['경비 철퇴', '청동 쇠도리', '절연 대철퇴', '묵음 철퇴'],
  ['지급 석궁', '도르래 석궁', '거울식 석궁', '역독 석궁'],
  ['연습 명령봉', '청자 명령봉', '식자공의 지휘봉', '활자 명령봉'],
  ['순찰등', '접점 수리등', '새벽 판독등', '황혼 판독등'],
  ['훈련 쌍날', '갈퀴 쌍도', '유령 쌍검', '이탈 쌍날'],
]
const tools = ['방패', '조준경', '명령판', '배터리', '리본']
const trades = [0, 1, 2, 1, 2]
weapons.forEach((list, i) => list.forEach((name, g) => add(name, 0, g, regions[i], trades[i], i)))
tools.forEach((name, i) =>
  ['견습', '예비', '수석'].forEach((tag, g) => add(tag + ' ' + name, 1, g, regions[i], trades[i], i)),
)
for (let slot = 2; slot <= 5; slot++) {
  ;['황동', '흑유리', '겹종이'].forEach((metal, style) =>
    ['야간', '순회', '관장'].forEach((tag, g) =>
      add(
        tag + ' ' + metal + ' ' + ['투구', '외투', '장갑', '장화'][slot - 2],
        slot,
        g,
        (slot + style - 2) % 8,
        style,
      ),
    ),
  )
}
;[
  '명패 목걸이',
  '코어 목걸이',
  '해시계 목걸이',
  '서원의 목걸이',
  '입장 반지',
  '복사 반지',
  '무한궤도 반지',
  '여명 반지',
  '서류 등짐',
  '철사 등짐',
  '보존 등짐',
  '마지막 등짐',
].forEach((name, i) =>
  add(
    name,
    i < 4 ? 6 : i < 8 ? 7 : 9,
    i === 11 ? 3 : Math.min(2, i % 4),
    i >= 10 ? 7 : i % 8,
    i >= 10 ? 2 : i % 3,
  ),
)

type Stat = 'armor' | 'power' | 'speed' | 'heal'
type Trait = [Stat, number]
export const archives: {
  name: string
  file: string
  note: string
  color: number
  pair: Trait
  full: Trait
}[] = [
  {
    name: '첫 기동',
    file: 'AUTOEXEC.BAT',
    note: '불 꺼진 전시실에서 가장 먼저 켜진 것은 안내 데스크의 초록 커서였다.',
    color: 0x72cfa7,
    pair: ['armor', 3],
    full: ['speed', 0.12],
  },
  {
    name: '적열 주물',
    file: 'HIMEM.SYS',
    note: '풀무장은 열로 휘어진 기억 칩을 녹여 잃어버린 주소를 주조했다.',
    color: 0xed8854,
    pair: ['power', 2],
    full: ['armor', 6],
  },
  {
    name: '수로 감시자',
    file: 'CHAIN.DAT',
    note: '늪으로 가라앉은 파일을 건지려면 끊어진 사슬의 첫 고리를 찾아야 한다.',
    color: 0x82abcb,
    pair: ['speed', 0.1],
    full: ['power', 4],
  },
  {
    name: '여덟 화음',
    file: 'ECHO.MOD',
    note: '마지막 관람객이 떠난 뒤에도 여덟 번째 채널에는 심장 소리가 남았다.',
    color: 0xe29abb,
    pair: ['heal', 0.08],
    full: ['armor', 7],
  },
  {
    name: '봉인 해독자',
    file: 'UNPACK.EXE',
    note: '서고의 마지막 금실을 풀자 지워진 이름들이 종이 위로 흘러나왔다.',
    color: 0xd4b275,
    pair: ['power', 4],
    full: ['heal', 0.12],
  },
  {
    name: '결손 추적자',
    file: 'CHKDSK.EXE',
    note: '맷돌이 삼키지 못한 섹터에는 누군가 손으로 그린 귀환 지도가 남아 있었다.',
    color: 0xe37278,
    pair: ['armor', 6],
    full: ['power', 6],
  },
  {
    name: '두 겹의 서약',
    file: 'MIRROR.COM',
    note: '어제의 원장은 사본이 원본의 죽음을 기억해야 한다고 가르쳤다.',
    color: 0xb093e6,
    pair: ['heal', 0.12],
    full: ['speed', 0.22],
  },
  {
    name: '영구 보존',
    file: 'RESTORE.EXE',
    note: '정리인은 삭제 명령을 끝내 실행하지 않았다. 마지막 줄에는 네 이름이 있었다.',
    color: 0x83e0e8,
    pair: ['power', 6],
    full: ['armor', 10],
  },
]
export function traitText([stat, n]: Trait) {
  return (
    { armor: '방어', power: '위력', speed: '이동', heal: '받는 회복' }[stat] +
    ' +' +
    (stat === 'heal' ? Math.round(n * 100) + '%' : n)
  )
}
export const archiveTitle = '원본의 증인'
export const archiveLogs = [
  '하늘소 ｜ 새벽 두 시, 전원을 뽑은 486이 혼자 켜졌다. 시작 파일 끝에 낯선 명령 하나가 있었다. 여덟 명의 접속 기록을 다른 드라이브로 옮기는 명령이었다.',
  '피시키드 ｜ 납땜 자국이 아직 따뜻했다. 누군가 메모리를 늘려 여덟 사람의 이름을 숨길 자리를 만들었다. 작업대 밑에서 작은 열쇠를 주웠다.',
  '하츠야 ｜ 열쇠로 나룻배의 사물함을 열었다. 안에는 주소가 여덟 줄 적힌 운송장이 있었다. 받는 사람 칸에는 모두 같은 말이 쓰여 있었다. 다음 관람객.',
  'Moonlord ｜ 운송장을 소리로 변환했다. 여덟 화음 밑에 한 목소리가 깔려 있었다. “파일 이름을 바꾸면 처음 올린 사람도 함께 기록해 주세요.”',
  '나현파파 ｜ 압축을 풀자 같은 게임의 서로 다른 판본이 나왔다. 한 사람은 소리를 고쳤고, 다른 사람은 한글 설명서를 썼다. 어느 하나도 중복이 아니었다.',
  'Ospaggi ｜ 결손 목록을 들여다봤다. 삭제국은 크기가 같은 파일을 같은 기록으로 분류했다. 내가 서명한 정리 명령이었다. 나는 잃어버린 여덟 주소를 지도에 표시했다.',
  '초귀요미아빠 ｜ 최강맥둥이와 밤새 두 디스크를 번갈아 읽었다. 한쪽에서 읽히지 않던 글자들이 다른 쪽에 남아 있었다. 마지막으로 복구한 것은 기증자의 서명이었다.',
  'Mahoraga ｜ 여덟 개의 서명 아래 빈 줄을 하나 남겼다. 처음 만든 사람과 다시 살린 사람을 함께 기록하기 위해서다. 오늘 그 줄에 당신의 이름을 적는다.',
]
export const archiveBit = (region: number, slot: number) => 1 << (region * 3 + slot - 2)
export const completedArchive = (mask: number, region: number) => ((mask >>> (3 * region)) & 7) === 7
export const allArchives = (s?: GearState) => s?.restored === 0xffffff
export const fragmentCost = 4
export const originalChance = 0.1
export const fragmentChance = (underground: boolean) => (underground ? 0.04 : 0.02)
// Save files and open orders reference catalogue positions. Only append new entries.
archives.forEach((set, region) => {
  const tier = Math.min(2, Math.floor((region + 1) / 3))
  ;['투구', '갑주', '장갑'].forEach((part, j) => {
    const [material] = gatherings[region][0]
    catalogue.push({
      name: set.name + ' ' + part,
      slot: 2 + j,
      grade: 4,
      level: Math.max(3, areas[region].level),
      region,
      power: j === 2 ? 2 + tier : 0,
      armor: 5 + tier * 3 + (j === 1 ? 3 : 0),
      specialty: j,
      options: [
        ['방어 +3', '회복 +3%'],
        ['방어 +3', '위력 +2'],
        ['위력 +2', '이동 +0.08'],
      ][j],
      cost: 200 + region * 250,
      bill: [[material, 3]],
      effect: '2부위 ' + traitText(set.pair) + ' · 3부위 추가 ' + traitText(set.full),
    })
  })
})
export function archiveCount(s: GearState, region: number) {
  return s.items.filter(
    (i) =>
      i.slot !== undefined &&
      !i.cracked &&
      i.durability > 0 &&
      catalogue[i.spec].grade === 4 &&
      catalogue[i.spec].region === region,
  ).length
}

export type Piece = {
  loan?: number
  id: number
  spec: number
  option: number
  maker: string
  stamp?: number
  plus: number
  durability: number
  slot?: number
  stored?: boolean
  locked?: boolean
  unlockAt?: number
  cracked?: boolean
  lining?: boolean
}
export type Stall = {
  key: number
  owner: string
  name: string
  price: number
  spec: number
  option: number
  piece?: Piece
}
export interface GearState {
  rev: number
  items: Piece[]
  stock: number[]
  vault: number[]
  specialty?: number
  restored?: number
  fragments?: number[]
  originals?: number[]
  shards: number[]
  plans: number
  remains: number
  stands: number
  rubbings?: Record<number, { maker: string; plus: number; count: number }>
  history: string[]
  offers: Stall[]
  hold?: { id: number; start: number }
}
export const blankGear = (): GearState => ({
  rev: 0,
  items: [],
  stock: mats.map(() => 0),
  vault: mats.map(() => 0),
  shards: areas.map(() => 0),
  plans: 0,
  remains: 0,
  stands: 0,
  history: [],
  offers: [],
})
const stacks = (arr: number[]) => arr.reduce((a, n) => a + Math.ceil(n / 99), 0)
export function slotsOf(s: GearState) {
  let bag = stacks(s.stock),
    storage = stacks(s.vault),
    worn = 0,
    capacity = 32
  for (const i of s.items) {
    if (i.stored) storage++
    else if (i.slot === undefined) bag++
    else {
      worn++
      if (i.slot === 9 && catalogue[i.spec].grade === 3) capacity += 4
    }
  }
  return { bag, capacity, storage, worn }
}
export const gearSlots = (b: Self) =>
  b.gear ? slotsOf(b.gear) : { bag: 0, capacity: 32, storage: 0, worn: 0 }
export function fits(s: GearState) {
  const { bag, capacity, storage } = slotsOf(s)
  return bag <= capacity && storage <= 80
}
export const listed = (s: GearState, id: number) => s.offers.some((o) => o.piece?.id === id)
export const locked = (i: Piece, now: number) => !!i.loan || i.locked || (i.unlockAt ?? 0) > now
export const compatible = (d: Spec, slot: number) => d.slot === slot || (d.slot === 7 && slot === 8)
export const canUse = (d: Spec, b: Self) => b.level >= d.level && (!d.jobs || d.jobs.includes(b.job))
export const optionText = (d: Spec, option: number) => (d.grade ? d.options[option] : '고정 능력')
export const masterBase = (s: GearState, d: Spec, now: number) =>
  s.items.find(
    (i) =>
      i.spec === d.base &&
      i.slot === undefined &&
      !i.stored &&
      !i.plus &&
      !i.cracked &&
      i.durability > 0 &&
      !locked(i, now) &&
      !listed(s, i.id),
  )
export function needPlan(b: Self, d: Spec) {
  if (d.grade === 4 && (b.gear?.fragments?.[d.region] ?? 0) < fragmentCost) return '복원 조각 부족'
  if (d.grade === 3 && !((b.gear?.plans ?? 0) & (1 << d.region))) return areas[d.region].boss + ' 도안 필요'
  if (d.grade === 2 && !hasExhibit(b, d.region)) return areas[d.region].exhibit + ' 전시 필요'
  return ''
}
export function stepFor(i: Piece): ForgeStep | undefined {
  const d = catalogue[i.spec]
  if (d.slot === 1 || d.slot >= 6 || (!d.grade && i.plus >= 3)) return
  const step = i.plus + 1
  return step <= 3
    ? { credits: [60, 120, 240][step - 1], success: 100, keep: 0, lower: 0, crack: 0, destroy: 0 }
    : forgeTable[step]
}
export function pieceStats(i: Piece) {
  const d = catalogue[i.spec],
    step = 1 + 0.03 * i.plus
  const opt = optionText(d, i.option)
  return {
    power: d.power * (d.slot === 0 ? step : 1) + (opt === '위력 +2' ? 2 : 0),
    armor:
      d.armor * (d.slot !== 0 ? step : 1) +
      (opt === '방어 +3' ? 3 : 0) -
      (d.grade === 3 && d.family === 0 ? 4 : 0),
    speed: (opt === '이동 +0.08' ? 0.08 : 0) + (i.lining ? 0.08 : 0),
    heal: opt === '회복 +3%' ? 0.03 : 0,
  }
}
export function gearBonus(b: Self) {
  const total = { power: 0, armor: 0, speed: 0, heal: 0 }
  if (!b.gear) return total
  let setCounts: number[] | undefined
  for (const i of b.gear.items) {
    if (i.slot === undefined || i.cracked || !i.durability) continue
    const d = catalogue[i.spec]
    if (d.grade === 4) {
      const counts = (setCounts ??= [])
      const n = (counts[d.region] = (counts[d.region] ?? 0) + 1)
      if (n >= 2) {
        const set = archives[d.region]
        const [stat, value] = n === 2 ? set.pair : set.full
        total[stat] += value
      }
    }
    const v = pieceStats(i)
    total.power += v.power
    total.armor += v.armor
    total.heal += v.heal
    total.speed += v.speed
    if (i.slot === 9 && catalogue[i.spec].grade === 3) total.speed -= (4.5 + races[b.race].speed) * 0.03
  }
  return total
}
export function gearSkill(b: Self, skill: Skill): Skill {
  const old = [1, 1, 2, 4, 6, 8][jobs[b.job].skills.indexOf(skill)]
  if (old && (b.field?.legacyLevel ?? 0) >= old && old < skill.level) skill = { ...skill, level: old }
  const weapon = b.gear?.items.find((i) => i.slot === 0 && !i.cracked && i.durability > 0)
  if (!weapon) return skill
  const d = catalogue[weapon.spec]
  if (d.grade !== 3) return skill
  if (d.family === 0 && (skill.kind === 'guard' || skill.kind === 'haste'))
    return { ...skill, cd: Math.max(1, skill.cd - 2) }
  if (d.family === 1 && skill.kind === 'aoe')
    return { ...skill, power: skill.power * 1.25, range: skill.range - 2 }
  if (d.family === 2 && skill.kind === 'hit')
    return { ...skill, cd: Math.max(1, skill.cd - 2), power: skill.power * 0.88 }
  if (d.family === 3 && (skill.kind === 'heal' || skill.kind === 'drain'))
    return { ...skill, power: skill.power * 1.25, cd: skill.cd + 2 }
  if (d.family === 4 && skill.kind === 'blink') return { ...skill, range: skill.range + 2, cd: skill.cd + 1 }
  return skill
}

export type GearCmd = { type: 'gear'; rev: number } & (
  | { op: 'restore'; spec: number; option: number }
  | { op: 'craft'; spec: number; option: number }
  | { op: 'supply'; recipe: number }
  | { op: 'equip'; id: number; slot: number }
  | {
      op: 'remove' | 'store' | 'fetch' | 'lock' | 'salvage' | 'repair' | 'enhance' | 'hold' | 'line'
      id: number
    }
  | { op: 'deposit' | 'withdraw'; mat: number }
  | { op: 'specialize'; index: number }
  | { op: 'plan'; region: number }
  | { op: 'stand' }
  | { op: 'sell'; id: number; price: number }
  | { op: 'order'; spec: number; option: number; price: number }
  | { op: 'cancel'; key: number }
  | { op: 'take'; owner: string; key: number; id: number }
)
const integer = (n: unknown, max = Number.MAX_SAFE_INTEGER, min = 0) =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max
export function validGear(value: unknown): value is GearCmd {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const c = value as Record<string, unknown>
  if (c.type !== 'gear' || !integer(c.rev) || !Object.hasOwn(c, 'op')) return false
  const count = Object.keys(c).length - 3
  const id = integer(c.id, Number.MAX_SAFE_INTEGER, 1),
    price = integer(c.price, 999999, 2)
  switch (c.op) {
    case 'restore':
    case 'craft':
    case 'order': {
      const d = integer(c.spec, catalogue.length - 1) && catalogue[c.spec as number]
      return (
        !!d &&
        (c.op !== 'restore' || d.grade === 4) &&
        integer(c.option, d.grade >= 2 ? 1 : 0) &&
        (c.op === 'order' ? count === 3 && price && !!d.grade : count === 2)
      )
    }
    case 'supply':
      return count === 1 && integer(c.recipe, supplies.length - 1)
    case 'equip':
      return count === 2 && id && integer(c.slot, 9)
    case 'remove':
    case 'store':
    case 'fetch':
    case 'lock':
    case 'salvage':
    case 'repair':
    case 'enhance':
    case 'hold':
    case 'line':
      return count === 1 && id
    case 'deposit':
    case 'withdraw':
      return count === 1 && integer(c.mat, mats.length - 1)
    case 'specialize':
      return count === 1 && integer(c.index, 2)
    case 'plan':
      return count === 1 && integer(c.region, 7)
    case 'stand':
      return count === 0
    case 'sell':
      return count === 2 && id && price
    case 'cancel':
      return count === 1 && integer(c.key)
    case 'take':
      return (
        count === 3 &&
        integer(c.key) &&
        integer(c.id) &&
        typeof c.owner === 'string' &&
        c.owner.length > 0 &&
        c.owner.length <= 80
      )
    default:
      return false
  }
}

export function compareGear(b: Self, piece: Piece, slot: number) {
  const s = b.gear ?? blankGear()
  const old = s.items.find((i) => i.slot === slot)
  const items = s.items.filter((i) => i.slot !== slot && i.id !== piece.id)
  const before = gearBonus(b),
    after = gearBonus({ ...b, gear: { ...s, items: [...items, { ...piece, slot }] } })
  return {
    old,
    power: after.power - before.power,
    armor: after.armor - before.armor,
    speed: after.speed - before.speed,
    heal: after.heal - before.heal,
  }
}
