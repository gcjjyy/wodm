import type { Self } from './protocol.js'

export const slotNames = { weapon: '무기 부품', armor: '방어구', accessory: '장신구' }
export type Slot = keyof typeof slotNames
type GearSpec = { slot: Slot; power: number; armor: number; level: number }
export const gear = {
  edge: { slot: 'weapon', power: 3, armor: 0, level: 1 },
  plate: { slot: 'armor', power: 0, armor: 8, level: 1 },
  band: { slot: 'accessory', power: 1, armor: 3, level: 1 },
  prism: { slot: 'weapon', power: 8, armor: 0, level: 5 },
  shell: { slot: 'armor', power: 0, armor: 20, level: 5 },
  core: { slot: 'accessory', power: 4, armor: 7, level: 8 },
} satisfies Record<string, GearSpec>
export type Gear = keyof typeof gear
export const items = {
  ore: '광석',
  potions: '붉은 앰풀',
  fuse: '정비 퓨즈',
  kit: '조립 키트',
  circuit: '금선 회로',
  edge: '가속 코일',
  plate: '절연 방호복',
  band: '동박 반지',
  prism: '진동 증폭기',
  shell: '황동 외피',
  core: '기억의 심장',
}
export type Item = keyof typeof items
export const itemKeys = Object.keys(items) as Item[]
export const slots = Object.keys(slotNames) as Slot[]
export const isGear = (value: unknown): value is Gear =>
  typeof value === 'string' && Object.hasOwn(gear, value)

type Recipe = {
  item: Exclude<Item, 'ore'>
  yield: number
  cost: number
  needs: Partial<Record<Item, number>>
}
export const recipes: Recipe[] = [
  { item: 'potions', yield: 3, cost: 18, needs: { ore: 1 } },
  { item: 'fuse', yield: 2, cost: 12, needs: { ore: 2 } },
  { item: 'kit', yield: 1, cost: 35, needs: { ore: 2, fuse: 1 } },
  { item: 'circuit', yield: 2, cost: 80, needs: { ore: 4, kit: 1 } },
  { item: 'edge', yield: 1, cost: 90, needs: { ore: 3, fuse: 1 } },
  { item: 'plate', yield: 1, cost: 100, needs: { ore: 4, fuse: 2 } },
  { item: 'band', yield: 1, cost: 120, needs: { ore: 4, fuse: 1 } },
  { item: 'prism', yield: 1, cost: 580, needs: { ore: 9, fuse: 2, circuit: 3 } },
  { item: 'shell', yield: 1, cost: 640, needs: { ore: 9, fuse: 2, circuit: 3 } },
  { item: 'core', yield: 1, cost: 950, needs: { ore: 15, fuse: 2, circuit: 4 } },
]
export interface BagState {
  stock: Partial<Record<Item, number>>
  equipped: Partial<Record<Slot, Gear>>
}
export function itemCount(b: Self, item: Item) {
  return item === 'ore' || item === 'potions' ? b[item] : (b.goods?.stock[item] ?? 0)
}
export function equipment(b: Self) {
  const out = { armor: 0, power: 0 }
  for (const slot of slots) {
    const key = b.goods?.equipped[slot]
    if (!isGear(key) || gear[key].slot !== slot) continue
    out.power += gear[key].power
    out.armor += gear[key].armor
  }
  return out
}
export const listingLimit = 6
export const maxQuantity = 999
export const maxPrice = 999999
export const saleFee = (total: number) => Math.ceil(total / 20)
export interface Listing {
  id: string
  seller: string
  name: string
  item: Item
  amount: number
  price: number
  expires: number
}
export interface Receipt {
  time: number
  item: Item
  amount: number
  kind: '구매' | '판매' | '만료' | '취소'
  credits: number
}
export interface MarketView {
  listings: Listing[]
  history: Receipt[]
}
export type MarketCmd = { type: 'market' } & (
  | { op: 'list'; item: Item; amount: number; price: number }
  | { op: 'cancel' | 'buy'; id: string }
  | { op: 'craft'; item: Recipe['item']; amount: number }
  | { op: 'equip'; item: Gear }
  | { op: 'unequip'; slot: Slot }
)
const amountOk = (n: unknown, cap: number) =>
  typeof n === 'number' && Number.isSafeInteger(n) && n > 0 && n <= cap
export function validMarket(c: any): c is MarketCmd {
  if (!c || c.type !== 'market') return false
  switch (c.op) {
    case 'buy':
    case 'cancel':
      return typeof c.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(c.id)
    case 'craft':
      return recipes.some((r) => r.item === c.item) && amountOk(c.amount, 10)
    case 'list':
      return (
        typeof c.item === 'string' &&
        Object.hasOwn(items, c.item) &&
        amountOk(c.amount, maxQuantity) &&
        amountOk(c.price, maxPrice) &&
        c.price >= 2
      )
    case 'equip':
      return isGear(c.item)
    case 'unequip':
      return slots.includes(c.slot)
    default:
      return false
  }
}
