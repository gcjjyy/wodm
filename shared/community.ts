import type { GuildRef } from './social.js'
import type { Point } from './physics.js'
export const flags = [
  { zone: 3, x: -10, z: 0 },
  { zone: 3, x: 10, z: 0 },
  { zone: 4, x: 0, z: 0 },
]
export const worksCost = { repair: 100, light: 50 }
export type Merit = 'delivery' | 'signal' | 'donation'
export type Treaty = 'war' | 'raid' | 'alliance'
export type CommunityCmd = { op: 'community' } & CommunityAction
export type CommunityAction =
  | { action: 'raid'; name: string }
  | { action: 'war' | 'alliance' | 'yes' | 'no' | 'tour' | 'like'; id: string }
  | { action: 'display' | 'crest'; index: number }
  | { action: 'diplomacy' | 'command'; text: string }
  | {
      action:
        'repair' | 'light' | 'rotate' | 'mark' | 'break' | 'detach' | 'disband' | 'cancelDisband' | 'forward'
    }
export const validCommunity = (c: any): boolean => {
  switch (c.action) {
    case 'raid':
      return typeof c.name === 'string' && /^[가-힣a-zA-Z0-9]{2,12}$/.test(c.name)
    case 'war':
    case 'alliance':
    case 'yes':
    case 'no':
    case 'tour':
    case 'like':
      return typeof c.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(c.id)
    case 'crest':
    case 'display':
      return Number.isInteger(c.index) && c.index >= 0 && c.index < 8
    case 'diplomacy':
    case 'command':
      return (
        typeof c.text === 'string' &&
        !!c.text.trim() &&
        c.text.length <= 100 &&
        !/[\p{C}\u2028\u2029]/u.test(c.text)
      )
    case 'repair':
    case 'light':
    case 'rotate':
    case 'mark':
    case 'break':
    case 'detach':
    case 'disband':
    case 'cancelDisband':
    case 'forward':
      return true
    default:
      return false
  }
}
export interface PublicWorks {
  balance: number
  freeUntil: number
  litUntil: number
  log: string[]
}
export const crests = ['◈', '♜', '☼', '✧', '⚑', '♞', '♛', '✪']
export interface Hall extends GuildRef {
  crest?: number
  exhibits: number[]
  likes: number
}
export interface War {
  id: string
  teams: GuildRef[]
  starts: number
  ends: number
  scores: number[]
  points: number[]
  progress: number[]
}
export interface Mark extends Point {
  zone: number
  by: string
  until: number
}
export interface CommunityView {
  requests: { kind: Treaty; from: string; id: string; expires: number }[]
  war?: War
  results: string[]
  ranking: (GuildRef & { score: number; totals: number[] })[]
  alliance?: GuildRef
  raid?: GuildRef[]
  mark?: Mark
  tour?: Hall & { until: number }
  halls: Hall[]
  featured?: GuildRef
  liked: boolean
  rotate: boolean
  disbandAt?: number
}
export function collideGate(b: Point, from: Point, f?: { gate: boolean; stage: string }) {
  if (!f || f.stage === 'ready') return
  const z = -7
  if (from.z < z === b.z < z) return
  const x = from.x + ((b.x - from.x) * (z - from.z)) / (b.z - from.z)
  if ((f.gate && Math.abs(x) <= 4) || Math.abs(x + 16) <= 2 || (Math.abs(x - 16) <= 2 && from.z < z)) return
  b.z = from.z < z ? z - 0.05 : z + 0.05
}
