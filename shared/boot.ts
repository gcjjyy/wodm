import type { Self } from './protocol.js'

export type BootState = { slot: number; presets: number[] }
export type BootCmd = { type: 'boot'; slot: number; mask: number }
export const capacity = 384
export const tools = [
  { name: 'TRACE.SYS', size: 192, stat: 'speed', value: 0.55, label: '이동 속도 +0.55 m/s' },
  { name: 'EARS.SYS', size: 128, stat: 'armor', value: 12, label: '방어력 +12' },
  { name: 'LAMP.SYS', size: 128, stat: 'power', value: 8, label: '공격력 +8' },
  { name: 'PACK.SYS', size: 192, stat: 'gold', value: 0.25, label: '사냥 크레딧 +25%' },
  { name: 'LOG.SYS', size: 96, stat: 'xp', value: 0.15, label: '사냥 경험치 +15%' },
  { name: 'INK.SYS', size: 96, stat: 'heal', value: 0.2, label: '체력 회복량 +20%' },
  { name: 'TONE.SYS', size: 64, stat: 'mana', value: 1, label: '초당 마나 회복 +1' },
] as const

export function memory(mask: number) {
  return tools.reduce((n, tool, i) => n + (mask & (1 << i) ? tool.size : 0), 0)
}

// There are only 128 tool combinations. Combat and movement can share immutable precomputed bonuses.
const bonuses = Array.from({ length: 1 << tools.length }, (_, mask) => {
  const stats = { speed: 0, armor: 0, power: 0, gold: 0, xp: 0, heal: 0, mana: 0 }
  if (memory(mask) <= capacity)
    tools.forEach((tool, i) => {
      if (mask & (1 << i)) stats[tool.stat] = tool.value
    })
  return Object.freeze(stats)
})
export function bootBonus(b: Self) {
  const mask = b.level >= 10 && b.boot ? b.boot.presets[b.boot.slot] : 0
  return bonuses[mask] ?? bonuses[0]
}

export function validBoot(c: unknown): c is BootCmd {
  if (!c || typeof c !== 'object') return false
  const { type, slot, mask } = c as Partial<BootCmd>
  return (
    type === 'boot' &&
    typeof slot === 'number' &&
    Number.isInteger(slot) &&
    slot >= 0 &&
    slot < 3 &&
    typeof mask === 'number' &&
    Number.isInteger(mask) &&
    mask >= 0 &&
    mask < bonuses.length &&
    memory(mask) <= capacity
  )
}
