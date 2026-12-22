import { validCommunity, type CommunityCmd, type CommunityView, type PublicWorks } from './community.js'
export type GroupKind = 'party' | 'guild'
export const roleLabels = {
  leader: '길드장',
  officer: '부관',
  quartermaster: '보급 담당',
  member: '단원',
  recruit: '수습',
}
export type Role = keyof typeof roleLabels
export const capacity = { party: 5, guild: 30 }
export const guildLevel = 10
export const guildCost = 3000
export const siegeRadius = 3
export const siegeXs = [-10, 0, 10]
export const siegeSeconds = 180
export const captureSeconds = 5

export interface Member {
  id: string
  name: string
  role: Role
  level: number
  zone: number
  hp: number
  maxHp: number
  online: boolean
}
export interface GroupView {
  id: string
  name: string
  members: Member[]
}
export interface Invitation {
  id: string
  group: GroupKind
  name: string
  sender: string
  expires: number
}
export interface Approval {
  id: string
  by: string
  name: string
  amount: number
  expires: number
}
export interface LedgerEntry {
  time: number
  amount: number
  name: string
  approvedBy?: string
}
export interface Bank {
  balance: number
  withdrawn: number
  pending: Approval | null
  ledger: LedgerEntry[]
}
export interface SiegePoint {
  owner: string | null
  lead: string | null
  progress: number
  contested: boolean
}
export interface LeagueRow extends GuildRef {
  points: number
  wins: number
  draws: number
  games: number
  captures: number
}
export interface Rally {
  point: number
  until: number
  by: string
}
export interface Team {
  rounds?: number
  contestedScore?: number
  id: string
  name: string
  score: number
}
export const formalRadius = 6
export const towerSeconds = 10
export const fuseHoldSeconds = 30
export const writeSeconds = 12
export const formalCapacity = 20
export const formalReserve = 5
export type SiegeStage = 'ready' | 'fuses' | 'towers' | 'record'
export type GuildRef = { id: string; name: string }
export interface SiegeSide extends GuildRef {
  guilds: GuildRef[]
  active: number
  reserve: number
}
export interface FormalView {
  mercenary?: boolean
  supplyAt?: number
  forward?: string[]
  stage: SiegeStage
  until: number
  gate: boolean
  held: number
  side: string | null
  role: 'active' | 'reserve' | 'observer'
  sides: SiegeSide[]
  writer: string | null
  waveAt: number
}
export interface SiegeView {
  formal?: FormalView
  honors?: string[]
  holder?: GuildRef & { at: number }
  points: SiegePoint[]
  teams: Team[]
  end: number
  next: number
  history: string[]
}
export interface SocialView {
  ladder?: LeagueRow[]
  meetup?: { zone: number; x: number; z: number; by: string; until: number }
  rally?: Rally
  community: CommunityView
  publicWorks: PublicWorks
  party: GroupView | null
  guild: GroupView | null
  bank: Bank | null
  invites: Invitation[]
  siege: SiegeView
}
export type SocialCmd = { type: 'social' } & (
  | CommunityCmd
  | { op: 'meetup'; zone: number; x: number; z: number }
  | { op: 'rally'; point: number }
  | { op: 'create'; group: 'party' }
  | { op: 'create'; group: 'guild'; name: string }
  | { op: 'invite'; group: GroupKind; name: string }
  | { op: 'accept' | 'decline' | 'approve' | 'reject'; id: string }
  | { op: 'leave'; group: GroupKind }
  | { op: 'kick'; group: GroupKind; id: string }
  | { op: 'role'; group: GroupKind; id: string; role: Role }
  | { op: 'chat'; group: GroupKind; text: string }
  | { op: 'deposit' | 'withdraw'; amount: number }
)
export function validSocial(c: any): c is SocialCmd {
  if (!c || c.type !== 'social') return false
  const group = c.group === 'party' || c.group === 'guild'
  const id = typeof c.id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(c.id)
  const name = typeof c.name === 'string' && /^[가-힣a-zA-Z0-9]{2,12}$/.test(c.name)
  switch (c.op) {
    case 'meetup':
      return (
        Object.keys(c).length === 5 &&
        Number.isInteger(c.zone) &&
        c.zone >= 0 &&
        c.zone <= 18 &&
        c.zone !== 17 &&
        [c.x, c.z].every((n) => Number.isFinite(n) && Math.abs(n) <= 21)
      )
    case 'rally':
      return Object.keys(c).length === 3 && Number.isInteger(c.point) && c.point >= 0 && c.point < 3
    case 'community':
      return validCommunity(c)
    case 'create':
      return c.group === 'party' || (c.group === 'guild' && name)
    case 'invite':
      return group && name
    case 'accept':
    case 'decline':
    case 'approve':
    case 'reject':
      return id
    case 'kick':
      return group && id
    case 'role':
      return group && id && typeof c.role === 'string' && Object.hasOwn(roleLabels, c.role)
    case 'leave':
      return group
    case 'chat':
      return (
        group &&
        typeof c.text === 'string' &&
        c.text.trim().length > 0 &&
        c.text.length <= 100 &&
        !/[\p{C}\u2028\u2029]/u.test(c.text)
      )
    case 'deposit':
    case 'withdraw':
      return Number.isSafeInteger(c.amount) && c.amount > 0 && c.amount <= 1_000_000
    default:
      return false
  }
}
