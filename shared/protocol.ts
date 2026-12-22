export interface Point {
  x: number
  z: number
}
export interface Entity extends Point {
  id: string
  name: string
  hp: number
  maxHp: number
  level: number
  angle: number
  job?: number
  race?: number
  variant?: number
  boss?: boolean
  hazard?: import('./field').Hazard
  downUntil?: number
  shieldUntil?: number
  badge?: string
  dye?: number
  outfit?: string
  look?: string
  crime?: number
  bounty?: number
  walking?: boolean
  carrying?: boolean
  attackAt?: number
  hitId?: string
  effect?: import('./catalog').Kind
  guardUntil?: number
  stunUntil?: number
  redUntil?: number
  hasteUntil?: number
  slowUntil?: number
}
export type Intent = { type: 'move' | 'drive'; x: number; z: number }
export interface Self extends Entity {
  gear?: import('./gear').GearState
  season?: import('./season').SeasonState
  field?: import('./field').FieldState
  trial?: import('./trial').TrialState
  keys?: string
  pendingSkill?: number
  skillAt?: number
  ack?: number
  intent?: Intent
  boot?: import('./boot').BootState
  goods?: import('./market').BagState
  forgeRevision?: number
  broken?: boolean
  drive?: import('./drive').DriveRecord
  mail?: import('./outbox').MailState
  quests?: import('./expedition').QuestState

  traitAt?: number
  combatUntil?: number
  pvpUntil?: number
  detainedUntil?: number
  job: number
  race: number
  mp: number
  maxMp: number
  xp: number
  nextXp: number
  credits: number
  potions: number
  ore: number
  plus: number
  kills: number
  exhibit: boolean
  cds: number[]
  potionAt: number
  target: string
  zone: number
}
export interface Offer {
  id: string
  seller: string
  buyer: string
  amount: number
  price: number
}
export interface Speech {
  id: string
  seq: number
  text: string
  until: number
}
export interface View {
  drive?: import('./drive').DriveView
  vault?: import('./guildVault').VaultView
  festival: import('./season').FestivalView
  stalls?: import('./gear').Stall[]
  desk: import('./field').DeskView
  speech?: Speech[]
  escort: import('./escort').EscortView
  ballot: import('./exhibit').ExhibitView
  now: number
  me: Self
  horizon?: Entity[]
  players: Entity[]
  mobs: Entity[]
  disk: Point | null
  offer: Offer | null
  messages: string[]
  market: import('./market').MarketView
  social: import('./social').SocialView
}
export type Cmd =
  | import('./outbox').MailCmd
  | { type: 'ground'; x: number; z: number; index: number }
  | import('./guildVault').VaultCmd
  | import('./gear').GearCmd
  | import('./season').SeasonCmd
  | import('./field').FieldCmd
  | import('./trial').TrialCmd
  | import('./escort').EscortCmd
  | import('./exhibit').ExhibitCmd
  | import('./boot').BootCmd
  | import('./market').MarketCmd
  | import('./forge').ForgeCmd
  | (Intent & { seq?: number })
  | { type: 'stop'; seq?: number }
  | { type: 'release'; seq?: number }
  | { type: 'keys'; keys: string }
  | import('./social').SocialCmd
  | import('./expedition').QuestCmd
  | { type: 'talk'; index: number }
  | {
      type: 'trait' | 'potion' | 'enhance' | 'buy' | 'exhibit' | 'pickup' | 'deliver' | 'revive' | 'cancel'
    }
  | { type: 'pace'; walking: boolean }
  | { type: 'travel'; zone: number }
  | { type: 'attack'; id: string; pvp?: boolean }
  | { type: 'skill'; index: number; id: string; pvp?: boolean }
  | { type: 'chat'; text: string }
  | { type: 'accept'; offerId: string }
  | { type: 'offer'; id: string; amount: number; price: number }
