export type ForgeCmd = { type: 'forge'; step: number; rev?: number } | { type: 'repair'; rev?: number }

export interface ForgeStep {
  credits: number
  success: number
  keep: number
  lower: number
  crack: number
  destroy: number
}

export const repairCost = { ore: 2, credits: 600 }
export const forgeTable: Readonly<Partial<Record<number, ForgeStep>>> = {
  4: { credits: 450, success: 70, keep: 30, lower: 0, crack: 0, destroy: 0 },
  5: { credits: 900, success: 50, keep: 0, lower: 40, crack: 10, destroy: 0 },
  6: { credits: 1800, success: 35, keep: 0, lower: 45, crack: 20, destroy: 0 },
  7: { credits: 3600, success: 20, keep: 0, lower: 50, crack: 0, destroy: 30 },
  8: { credits: 7200, success: 10, keep: 0, lower: 50, crack: 0, destroy: 40 },
}

export function validForge(value: unknown): value is ForgeCmd {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.hasOwn(value, 'type'))
    return false
  const c = value as { type?: unknown; step?: unknown; rev?: unknown }
  const hasRevision = Object.hasOwn(value, 'rev')
  if (hasRevision && (typeof c.rev !== 'number' || !Number.isSafeInteger(c.rev) || c.rev < 0)) return false
  const fields = Object.keys(value).length - Number(hasRevision)
  if (c.type === 'repair') return fields === 1
  return (
    c.type === 'forge' &&
    fields === 2 &&
    Object.hasOwn(value, 'step') &&
    typeof c.step === 'number' &&
    Number.isInteger(c.step) &&
    !!forgeTable[c.step]
  )
}
