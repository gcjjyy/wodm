import { catalogue, listed, locked, type Piece, type GearState } from './gear.js'
import type { Role } from './social.js'

const actions = ['deposit', 'borrow', 'approve', 'deny', 'return', 'recall', 'claim'] as const
export type VaultCmd = { type: 'vault'; op: (typeof actions)[number]; id: number; rev: number }
export type VaultLine = {
  id: number
  rev: number
  inventory: number
  lender: string
  holder?: string
  expires?: number
  request?: { by: string; first?: string; until: number }
}
export type Parcel = { id: number; at: number; reason: string; piece?: Piece; mat?: number; count?: number }
export type VaultLog = { at: number; text: string }
export interface VaultView {
  entries: (VaultLine & { piece: Piece })[]
  mail: Parcel[]
  log: VaultLog[]
}
export const vaultLimit = 40
export const officer = (role?: Role) => role === 'leader' || role === 'officer'
export const lendable = (s: GearState, i: Piece, now: number) =>
  catalogue[i.spec].grade > 0 &&
  !i.loan &&
  !locked(i, now) &&
  !listed(s, i.id) &&
  i.slot === undefined &&
  !i.stored &&
  !i.cracked &&
  i.durability > 0
export function validVault(x: unknown): x is VaultCmd {
  if (!x || typeof x !== 'object' || Array.isArray(x) || Object.keys(x).length !== 4) return false
  const c = x as VaultCmd
  return (
    c.type === 'vault' &&
    actions.includes(c.op) &&
    Number.isSafeInteger(c.id) &&
    c.id > 0 &&
    Number.isSafeInteger(c.rev) &&
    c.rev >= 0
  )
}
