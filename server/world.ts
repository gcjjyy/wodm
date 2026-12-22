import { inRelay, relayAt, recovered, fragmentReward, fileReward, recoveryDelay } from '../shared/relays.js'
import { land, offset, nearEdge, crossingAt, surface, type Border } from '../shared/continent.js'
import { advanceDuty, buyAtBooth, campAction, campKill } from './camp.js'
import { Drive, drivePattern } from './drive.js'
import { driveZone, driveLevel } from '../shared/drive.js'
import { mailAct, mailKill } from './outbox.js'
import { contribute, bonusDraw, resetBattle } from './contribution.js'
import { nearRoad, goal, ranks, titles, master, multiplier } from '../shared/journey.js'
import { validKeys } from '../shared/skillKeys.js'
import { Escorts } from './escort.js'
import { GuildVault } from './guildVault.js'
import { beastHit, beastStride, beastLoot, resetBeast } from './beasts.js'
import { Desk, blocked } from './desk.js'
import { Seasons } from './season.js'
import { gearAct, gearStalls, gearDrop, wearGear, closeStall } from './gear.js'
import { catalogue, gearBonus, gearSkill } from '../shared/gear.js'
import { danger, growth, pattern, validField, type FieldCmd } from '../shared/field.js'
import { areas } from '../shared/expedition.js'
import { Ballot } from './exhibit.js'
import { forgeAct } from './forge.js'
import { bootBonus } from '../shared/boot.js'
import { isPvP, isDungeon } from '../shared/catalog.js'
import { Social } from './social.js'
import { Market } from './market.js'
import { bootAct } from './boot.js'
import { questTalk, questVisit, questKill, questAct } from './expedition.js'
import { blockedShot, walkSpeed } from '../shared/physics.js'
import { npcs, jobs, zones, type Skill } from '../shared/catalog.js'
import type { Cmd, Entity, Point, Speech, Self, View } from '../shared/protocol.js'
import { approach, bound, bountyPayment, distance } from './simMath.js'
import {
  activateRace,
  armor,
  gainXp,
  newPlayer,
  outdoorPopulation,
  weaponPower,
  type Player,
  type Mob,
} from './simActors.js'
import { Trades, tell } from './simTrade.js'

type Fighter = Player | Mob
type Strike = { from: Fighter; to: Fighter; skill?: Skill; illegal?: boolean }
type Incident = { attacker: string; victim: string; time: number; amount: number; illegal: boolean }
type Saved = {
  drive?: ReturnType<Drive['save']>
  seasons?: ReturnType<Seasons['save']>
  vault?: ReturnType<GuildVault['save']>
  progression?: number
  desk?: ReturnType<Desk['save']>
  escort?: ReturnType<Escorts['save']>
  ballot?: ReturnType<Ballot['save']>
  social?: ReturnType<Social['save']>
  market?: ReturnType<Market['save']>
  now: number
  players: Player[]
  mobs: Omit<Mob, 'threat'>[]
  disk: Point | null
  diskReady: number
  crimes: [string, number][]
  restricted: [string, number][]
  incidents: Incident[]
}

const isPlayer = (unit: Fighter): unit is Player => 'online' in unit
const key = (a: string, b: string) => JSON.stringify([a, b])
const pair = (a: string, b: string) => (a < b ? key(a, b) : key(b, a))
const awake = (fighter: Fighter, now: number) => fighter.body.hp > 0 && (fighter.body.stunUntil ?? 0) <= now
const visible = (p: Player, now: number) => p.online || p.leaveAt > now
const wanted = (p: Player, now: number) => p.redUntil > now || (p.body.crime ?? 0) >= 50
const face = (a: Entity, b: Point) => {
  if (distance(a, b) > 0.01) a.angle = Math.atan2(b.x - a.x, b.z - a.z)
}
const clearSkill = (p: Player) => {
  p.queuedSkill = undefined
  p.queuedUntil = undefined
}
const clearTarget = (p: Player) => {
  clearSkill(p)
  p.chasing = false
  p.body.target = ''
  p.hostile = false
}
const stop = (p: Player) => {
  p.driving = undefined
  p.tap = undefined
  p.dest = undefined
  clearTarget(p)
}
// Only equipped colours and grades travel to nearby clients. Ownership and options stay private.
function outfit(b: Self) {
  if (!b.gear) return
  const parts = Array<string>(10).fill('0')
  for (const item of b.gear.items) {
    if (item.slot === undefined) continue
    const grade = catalogue[item.spec].grade
    const style = 1 + grade + 4 * ((item.stamp ?? -1) + 1) + (item.plus >= 5 ? 16 : 0)
    parts[item.slot] =
      grade === 4
        ? String.fromCharCode(65 + catalogue[item.spec].region + (item.plus >= 5 ? 8 : 0))
        : style.toString(36)
  }
  return parts.join('')
}
const publicPlayer = ({ body: b, redUntil, slowUntil, hasteUntil }: Player): Entity => ({
  redUntil,
  slowUntil,
  hasteUntil,
  walking: b.walking,
  id: b.id,
  name: b.name,
  job: b.job,
  race: b.race,
  level: b.level,
  x: b.x,
  z: b.z,
  angle: b.angle,
  hp: b.hp,
  look: b.look,
  outfit: outfit(b),
  dye: b.dye,
  badge: b.badge,
  downUntil: b.downUntil,
  shieldUntil: b.shieldUntil,
  maxHp: b.maxHp,
  crime: b.crime,
  bounty: b.bounty,
  attackAt: b.attackAt,
  hitId: b.hitId,
  effect: b.effect,
  stunUntil: b.stunUntil,
  guardUntil: b.guardUntil,
  carrying: b.carrying,
})

function combatState(p: Player) {
  const { hp, mp, cds, traitAt, guardUntil, stunUntil, attackAt, hitId, effect, x, z, angle } = p.body
  const { combatUntil, hasteUntil, slowUntil, immuneUntil, attackReady, skillReady, pveAt } = p
  return {
    body: { hp, mp, cds: cds.slice(), traitAt, guardUntil, stunUntil, attackAt, hitId, effect, x, z, angle },
    timers: { combatUntil, hasteUntil, slowUntil, immuneUntil, attackReady, skillReady, pveAt },
  }
}
const diskOrigin = { x: 0, z: -15 }
const checkpoint = { x: 0, z: 15 }

/** A single writer for the world. Commands affect only their authenticated
 * character. One tick is always 50ms of movement, even after a delayed timer. */
export class World {
  private ground = new Map<Player, Point & { index: number }>()
  private players = new Map<string, Player>()
  private speech = new Map<string, Speech>()
  private listeningSince = new Map<string, number>()
  private speechSeq = 0
  private drive: Drive
  private mobs = outdoorPopulation()
  private vault: GuildVault
  readonly desk: Desk
  private seasons: Seasons
  private spar = new Map<string, { mob: Mob; original: ReturnType<typeof combatState>; start: number }>()
  private escort: Escorts
  private ballot: Ballot
  private owners = new Map<string, string>()
  private social: Social
  private market: Market
  private trades = new Trades()
  private disk: Point | null = { ...diskOrigin }
  private diskReady = 0
  private crimes = new Map<string, number>()
  private restricted = new Map<string, number>()
  private incidents: Incident[] = []
  private now = 0
  private nextSecond = 0

  constructor(snapshot?: Saved | null) {
    this.vault = new GuildVault(snapshot?.vault)
    this.desk = new Desk(snapshot?.desk)
    this.seasons = new Seasons(snapshot?.seasons)
    this.escort = new Escorts(snapshot?.escort)
    this.ballot = new Ballot(snapshot?.ballot)
    this.social = new Social(snapshot?.social)
    this.market = new Market(snapshot?.market)
    this.drive = new Drive(
      snapshot?.drive,
      snapshot?.mobs
        .filter((m) => m.zone === driveZone)
        .map((m) => ({ ...m, body: { ...m.body, hazard: undefined }, threat: new Map() })),
    )
    this.mobs.push(...this.drive.units)
    if (!snapshot) return
    this.now = snapshot.now
    this.disk = snapshot.disk
    this.diskReady = snapshot.diskReady
    this.crimes = new Map(snapshot.crimes)
    this.restricted = new Map(snapshot.restricted)
    this.incidents = snapshot.incidents
    for (const p of snapshot.players) {
      stop(p)
      if (!snapshot.progression) (p.body.field ??= {}).legacyLevel = p.body.level
      closeStall(p)
      if (p.body.field) {
        delete p.body.field.practice
        delete p.body.field.channel
      }
      if (p.online) p.leaveAt = snapshot.now + 20_000
      p.online = false
      p.messages = []
      this.players.set(p.body.id, p)
    }
    // Pending attacks and unaccepted proposals never outlive a process.
    const old = new Map(snapshot.mobs.map((m) => [m.body.id, m]))
    this.mobs = this.mobs.map((m) => {
      if (m.zone === driveZone) return m
      const prior = old.get(m.body.id)
      return prior ? { ...prior, body: { ...prior.body, hazard: undefined }, threat: new Map() } : m
    })
  }

  save(): Saved {
    return {
      now: this.now,
      progression: 1,
      drive: this.drive.save(),
      vault: this.vault.save(),
      seasons: this.seasons.save(),
      desk: this.desk.save(),
      escort: this.escort.save(),
      ballot: this.ballot.save(),
      social: this.social.save(),
      market: this.market.save(),
      players: [...this.players.values()].map((p) => {
        const original = this.spar.get(p.body.id)?.original
        const field = p.body.field && structuredClone(p.body.field)
        if (field) {
          delete field.practice
          delete field.channel
        }
        return {
          ...p,
          ...original?.timers,
          messages: [],
          body: {
            ...p.body,
            ...original?.body,
            field,
            season: p.body.season && structuredClone(p.body.season),
            cds: [...(original?.body.cds ?? p.body.cds)],
          },
        }
      }),
      mobs: this.mobs.map(({ threat, ...m }) => ({ ...m, body: { ...m.body } })),
      disk: this.disk,
      diskReady: this.diskReady,
      crimes: [...this.crimes],
      restricted: [...this.restricted],
      incidents: this.incidents.slice(),
    }
  }

  // A sequence cutoff also distinguishes messages sent before and after a join in the same tick.
  resetSpeech(id: string) {
    this.listeningSince.set(id, this.speechSeq)
    this.speech.delete(id)
  }

  join(id: string, name: string, race: number, job: number, owner = id, look = '000000') {
    this.resetSpeech(id)
    this.owners.set(id, owner)
    const existing = this.players.get(id)
    const p = existing ?? newPlayer(id, name, race, job)
    if (!existing) {
      this.placeAtEntrance(p)
      if (/^[0-2]{5}[0-6]$/.test(look)) {
        p.body.look = look
        if (+look[5]) p.body.dye = +look[5] - 1
      }
    }
    this.players.set(id, p)
    p.body.ack = 0
    delete p.body.walking
    this.social.owner(id, owner)
    p.online = true
    this.seasons.join(p, this.now, owner)
    p.leaveAt = 0
    stop(p)
    tell(
      p,
      p.body.exhibit
        ? '중앙홀의 부팅등이 켜져 있습니다.'
        : '하늘소 › 드디어 접속했군. 파란 디스켓을 가져왔네.',
    )
  }

  leave(id: string) {
    const p = this.players.get(id)
    if (!p || !p.online) return
    this.endSpar(p)
    this.seasons.leave(p, this.now)
    this.desk.leave(p)
    closeStall(p)
    if (p.body.field) delete p.body.field.channel
    this.speech.delete(id)
    this.listeningSince.delete(id)
    p.online = false
    p.leaveAt = this.now + 20_000
    stop(p)
    this.escort.tick(this.players, this.now)
    this.trades.cancel(id)
  }

  removeHero(id: string, persist: (snapshot: Saved) => void) {
    if (this.players.get(id)?.online) return '접속 중인 캐릭터입니다.'
    if (this.social.grouped(id)) return '먼저 파티와 길드에서 탈퇴하세요.'
    if (this.market.save().listings.some((l) => l.seller === id)) return '먼저 위탁 판매를 취소하세요.'
    const snapshot = this.save()
    snapshot.players = snapshot.players.filter((p) => p.body.id !== id)
    persist(snapshot)
    this.players.delete(id)
    this.owners.delete(id)
    for (const mob of this.mobs) mob.threat.delete(id)
  }
  progress(id: string) {
    const b = this.players.get(id)?.body
    return { level: b?.level ?? 1, plus: b?.plus ?? 0, dye: b?.dye, outfit: b && outfit(b) }
  }

  // Nearby silhouettes are separate from combat / targeting and private character data.
  private horizon(me: Player) {
    const b = me.body,
      others: Entity[] = []
    if (!land(b.zone) || this.spar.has(b.id)) return others
    const include = (zone: number, e: Entity, project?: Player) => {
      if (!land(zone) || b.zone === zone) return
      const delta = offset(b.zone, zone),
        x = e.x + delta.x,
        z = e.z + delta.z
      if (Math.hypot(x - b.x, z - b.z) > 46) return
      others.push({ ...(project ? publicPlayer(project) : e), x, z })
    }
    for (const q of this.players.values())
      if (visible(q, this.now) && !this.spar.has(q.body.id)) include(q.body.zone, q.body, q)
    for (const m of this.mobs) if (m.body.hp > 0) include(m.zone, m.body)
    return others
  }
  view(id: string): View {
    const p = this.players.get(id)!
    const me = {
      ...p.body,
      field: p.body.field && structuredClone(p.body.field),
      season: p.body.season && structuredClone(p.body.season),
      pendingSkill: p.queuedSkill,
      skillAt: p.skillReady,
      intent: p.driving
        ? { type: 'drive' as const, ...p.driving }
        : p.dest
          ? { type: 'move' as const, ...p.dest }
          : undefined,
      cds: [...p.body.cds],
      redUntil: p.redUntil,
      slowUntil: p.slowUntil,
      hasteUntil: p.hasteUntil,
      combatUntil: p.combatUntil,
      pvpUntil: p.pvpUntil,
      detainedUntil: p.detainedUntil,
    }
    const players: Entity[] = []
    const speech: Speech[] = []
    const since = this.listeningSince.get(id) ?? this.speechSeq
    for (const q of this.players.values()) {
      if (
        q.body.zone !== me.zone ||
        !visible(q, this.now) ||
        (q !== p && (this.spar.has(id) || this.spar.has(q.body.id)))
      )
        continue
      players.push(publicPlayer(q))
      const line = this.speech.get(q.body.id)
      if (!blocked(p, q.body.id) && line && line.seq > since && line.until > this.now) speech.push(line)
    }
    return {
      now: this.now,
      me,
      drive: this.drive.view(
        id,
        [...this.players.values()].filter((q) => q.online && q.body.zone === driveZone).length,
      ),
      players,
      horizon: this.horizon(p),
      speech,
      festival: this.seasons.view(p, this.now),
      stalls: me.zone === 0 ? gearStalls(this.players) : [],
      vault: this.vault.view(id, this.players, this.social, this.now),
      desk: this.desk.view(
        p,
        this.now,
        this.mobs.filter((m) => m.body.boss && m.zone !== driveZone).map((m) => m.respawnAt),
      ),
      mobs: (this.spar.has(id) ? [this.spar.get(id)!.mob] : me.zone === 17 ? this.social.guards() : this.mobs)
        .filter(
          (m) =>
            m.zone === me.zone &&
            m.body.hp > 0 &&
            (!m.body.id.startsWith('wild-') || distance(me, m.body) < 55),
        )
        .map((m) => ({ ...m.body, slowUntil: m.slowUntil })),
      disk: me.zone === 3 && this.disk ? { ...this.disk } : null,
      offer: this.trades.view(id),
      escort: this.escort.view(id, this.players, this.now),
      ballot: this.ballot.view(this.owners.get(id) ?? id, this.now),
      social: this.social.view(id, this.players, this.now),
      market: this.market.view(id, this.now),
      messages: p.messages.slice(),
    }
  }

  private broadcast(text: string) {
    for (const p of this.players.values()) if (p.online) tell(p, text)
  }

  act(id: string, cmd: Cmd) {
    const p = this.players.get(id)
    if (!p?.online || !cmd) return
    const b = p.body
    if (cmd.type === 'pace') {
      if (typeof cmd.walking === 'boolean') b.walking = cmd.walking
      return
    }
    if (cmd.type === 'keys') {
      if (validKeys(cmd.keys)) b.keys = cmd.keys
      return
    }
    if (cmd.type === 'chat') {
      if (this.desk.muted(p) > this.now) return tell(p, '채팅이 일시 제한되었습니다.')
      if (typeof cmd.text !== 'string' || p.lastChat > this.now) return
      const text = cmd.text
        .replace(/[\p{Cc}\p{Cf}]/gu, '')
        .trim()
        .slice(0, 100)
      if (text) {
        p.lastChat = this.now + 750
        const duration = Math.min(9500, 4500 + text.length * 50)
        this.speech.set(id, { id, seq: ++this.speechSeq, text, until: this.now + duration })
        this.desk.record(this.now, id, text)
        for (const q of this.players.values()) if (q.online && !blocked(q, id)) tell(q, b.name + ' › ' + text)
      }
      return
    }
    if (
      (cmd.type === 'drive' || cmd.type === 'move' || cmd.type === 'stop' || cmd.type === 'release') &&
      cmd.seq !== undefined
    ) {
      if (cmd.seq <= (b.ack ?? 0)) return
      b.ack = cmd.seq
    }
    if (b.field?.channel && !['release', 'chat'].includes(cmd.type)) delete b.field.channel
    if (cmd.type === 'stop' || cmd.type === 'skill' || cmd.type === 'travel' || cmd.type === 'attack')
      this.ground.delete(p)
    if (cmd.type === 'stop' || cmd.type === 'release') {
      // Keep at most one movement step if a press and release both arrived between ticks.
      const tap = p.driveBegan === this.now ? p.driving : undefined
      if (cmd.type === 'stop') stop(p)
      else p.driving = undefined
      p.tap = tap
      return
    }
    if (cmd.type === 'cancel') return this.trades.cancel(id)
    if (cmd.type === 'field' && cmd.op === 'exit') return this.endSpar(p)
    if (this.spar.has(id) && !['move', 'drive', 'attack', 'skill', 'trait'].includes(cmd.type))
      return tell(p, '연습을 마친 뒤 이용하세요.')
    if (
      cmd.type === 'field' &&
      cmd.op === 'rise' &&
      !b.hp &&
      b.field?.terminal &&
      b.zone !== 17 &&
      p.detainedUntil <= this.now &&
      p.pvpUntil <= this.now
    ) {
      b.hp = b.maxHp
      b.mp = b.maxMp
      b.downUntil = 0
      this.travel(p, b.field.terminal, true)
      b.shieldUntil = this.now + 8000
      return
    }
    if (cmd.type === 'revive' && b.hp <= 0) {
      if (b.zone === 17 && this.social.view(id, this.players, this.now).siege.formal?.role === 'active')
        return
      b.downUntil = 0
      b.hp = b.maxHp
      b.mp = b.maxMp
      p.pvpUntil = b.stunUntil = p.slowUntil = p.combatUntil = 0
      this.travel(p, 0, true)
      return tell(p, '중앙홀에서 다시 깨어났습니다.')
    }
    if (!awake(p, this.now)) return
    if ((b.shieldUntil ?? 0) > this.now && cmd.type !== 'move' && cmd.type !== 'drive')
      return tell(p, '부활 보호가 끝나야 행동할 수 있습니다.')
    switch (cmd.type) {
      case 'field':
        return this.field(p, cmd)
      case 'vault':
        return this.vault.act(p, cmd, this.players, this.social, this.now, this.owners)
      case 'gear':
        return gearAct(p, cmd, this.now, this.players, this.social.freeRepair(this.now))
      case 'season':
        return this.seasons.act(p, cmd, this.players, this.now, this.social)
      case 'trial':
        return this.desk.trial(p, cmd, this.players, this.now)
      case 'escort':
        return this.escort.act(id, cmd, this.players, this.now)
      case 'vote': {
        const before = b.ore
        this.ballot.act(this.owners.get(id) ?? id, p, cmd, this.now)
        if (before > b.ore) this.social.contribute(id, 'donation', this.now)
        return
      }
      case 'repair':
      case 'forge':
        return forgeAct(p, cmd)
      case 'social':
        if (
          cmd.op === 'invite' &&
          [...this.players.values()].some((q) => q.body.name === cmd.name && blocked(q, id))
        )
          return tell(p, '초대를 보낼 수 없습니다.')
        if (
          (cmd.op === 'chat' || (cmd.op === 'community' && ['command', 'diplomacy'].includes(cmd.action))) &&
          this.desk.muted(p) > this.now
        )
          return
        if (cmd.op === 'leave' && cmd.group === 'party') this.desk.unlink(id)
        this.social.act(id, cmd, this.players, this.now)
        this.vault.tick(this.players, this.social, this.now)
        return
      case 'market': {
        const result = this.market.act(id, cmd, this.players, this.now)
        if (typeof result === 'number') this.social.levy(result)
        return
      }
      case 'boot':
        return bootAct(p, cmd)
      case 'mail':
        return mailAct(p, cmd)
      case 'quest':
        return questAct(p, cmd)
      case 'talk': {
        const npc = npcs[cmd.index]
        if (!npc || npc.zone !== b.zone || distance(npc, b) > 7)
          return tell(p, '대화 상대에게 가까이 다가가세요.')
        this.seasons.talk(p, cmd.index, this.now)
        return questTalk(p, cmd.index)
      }
      case 'drive':
        if (!Number.isFinite(cmd.x) || !Number.isFinite(cmd.z)) return
        this.manual(p)
        if (!p.driving) p.driveBegan = this.now
        p.dest = p.tap = undefined
        p.driving = Math.hypot(cmd.x, cmd.z) > 0.001 ? { x: cmd.x, z: cmd.z } : undefined
        p.driveUntil = this.now + 600
        return
      case 'move':
        if (!Number.isFinite(cmd.x) || !Number.isFinite(cmd.z)) return
        this.manual(p)
        p.driving = p.tap = undefined
        p.dest =
          land(b.zone) && !this.spar.has(id) ? { x: cmd.x, z: cmd.z } : { x: bound(cmd.x), z: bound(cmd.z) }
        break
      case 'travel': {
        const enter =
          b.zone === 0 && (cmd.zone === 17 || cmd.zone === driveZone) && distance(b, { x: 0, z: 4 }) <= 8
        const leave = (b.zone === 17 || b.zone === driveZone) && cmd.zone === 0
        if (!enter && !leave) return tell(p, '지상은 길을 따라 이동하고 던전은 입구를 이용하세요.')
        return this.travel(p, cmd.zone)
      }
      case 'ground':
        if (
          b.zone >= 1 &&
          (b.zone <= 16 || b.zone === driveZone) &&
          jobs[b.job].skills[cmd.index]?.kind === 'aoe' &&
          Number.isFinite(cmd.x) &&
          Number.isFinite(cmd.z)
        )
          this.ground.set(p, { x: cmd.x, z: cmd.z, index: cmd.index })
        else tell(p, '지면 조준은 사냥터에서만 가능합니다.')
        return
      case 'skill':
      case 'attack':
        return this.aim(p, cmd)
      case 'trait': {
        const prev = b.traitAt
        const message = activateRace(p, this.now)
        if (b.traitAt !== prev) {
          b.attackAt = this.now
          b.hitId = undefined
          b.effect = b.race === 1 ? 'haste' : b.race === 2 || b.race === 6 ? 'guard' : 'heal'
        }
        if (message) tell(p, message)
        break
      }
      case 'potion':
        if (b.potionAt > this.now || b.hp >= b.maxHp) return
        if (b.potions < 1) return tell(p, '중앙홀에서 붉은 앰풀을 구매하세요.')
        b.hp = Math.min(
          b.maxHp,
          b.hp + Math.ceil(b.maxHp * 0.18 * (1 + bootBonus(b).heal + gearBonus(b).heal + growth(b).heal)),
        )
        b.potions--
        b.potionAt = this.now + 12_000
        break
      case 'buy':
      case 'exhibit':
      case 'enhance':
        if (b.zone !== 0) return tell(p, '중앙홀에서만 이용할 수 있습니다.')
        if (cmd.type === 'buy') {
          if (b.credits < 12) return tell(p, '12 크레딧이 필요합니다.')
          b.credits -= 12
          b.potions++
          return tell(p, '붉은 앰풀 1개 구매 · −12 크레딧')
        }
        if (cmd.type === 'exhibit') {
          if (b.exhibit) return tell(p, '이미 등록한 전시품입니다.')
          if (b.kills < 3) return tell(p, '부팅 정원의 몬스터를 셋 처치하세요.')
          b.exhibit = true
          b.credits += 150
          b.ore += 3
          return tell(p, '부팅등 전시 완료 · +150 크레딧 · 광석 +3')
        }
        if (b.plus >= 3) return tell(p, '최대 강화 단계입니다.')
        const cost = [60, 120, 240][b.plus]
        if (b.credits < cost || b.ore < b.plus + 1) return tell(p, '광석 또는 크레딧이 부족합니다.')
        b.credits -= cost
        b.plus++
        b.ore -= b.plus
        return tell(p, '피시키드 · 무기 +' + b.plus + ' 강화 성공!')
      case 'pickup':
        if (b.zone !== 3 || b.carrying) return
        if (!this.disk || distance(b, this.disk) > 3) return tell(p, '청색 디스켓 3m 안으로 접근하세요.')
        this.disk = null
        b.carrying = true
        return this.broadcast(b.name + ' 님이 청색 디스켓을 운반합니다.')
      case 'deliver':
        if (b.zone !== 3 || !b.carrying) return
        if (distance(b, checkpoint) > 3) return tell(p, '남쪽 검수대 3m 안으로 접근하세요.')
        advanceDuty(p, 3, this.now, 'deliver')
        this.escort.finish(id, this.players, true)
        b.carrying = false
        this.diskReady = this.now + 30_000
        this.social.contribute(id, 'delivery', this.now)
        b.credits += 200
        b.ore += 3
        return this.broadcast(b.name + ' 님의 운반 성공 · +200 크레딧 · 광석 +3')
      case 'offer':
        return this.trades.propose(p, this.players.get(cmd.id), cmd.amount, cmd.price, this.now)
      case 'accept': {
        const partner = this.trades.accept(id, cmd.offerId, this.now)
        if (partner) this.restricted.set(pair(id, partner), this.now + 7 * 86_400_000)
      }
    }
  }

  private train(p: Player) {
    const b = p.body,
      rank = b.field?.rank ?? 0
    if (!b.zone || b.zone === 17 || rank >= 5 || b.level < ranks[rank]) return
    const f = (b.field ??= {})
    if ((f.practiceHits ?? 0) >= goal(rank)) return
    f.practiceHits = (f.practiceHits ?? 0) + 1
    if (f.practiceHits === goal(rank)) tell(p, '직업 과제 달성 · 중앙홀 훈련실 [N]에서 승급하세요.')
  }
  private field(p: Player, cmd: FieldCmd) {
    if (!validField(cmd)) return
    const b = p.body,
      f = (b.field ??= {})
    if (cmd.op === 'decode' || cmd.op === 'rest') {
      if (cmd.zone !== b.zone || !inRelay(b)) return tell(p, '유적에서 3m 안으로 다가가세요.')
      if (cmd.op === 'decode') {
        if (recovered(b, b.zone)) return
        f.fragments = (f.fragments ?? 0) | (1 << (b.zone - 1))
        const complete = f.fragments === 255
        const credits = fragmentReward + (complete ? fileReward : 0)
        b.credits += credits
        return tell(
          p,
          (complete ? 'AUTOEXEC.BAT 복원 완료' : relayAt(b).name + ' · ' + relayAt(b).letter + ' 복원') +
            ' · +' +
            credits +
            ' Cr',
        )
      }
      if (b.carrying || Math.max(p.combatUntil, p.pvpUntil, p.detainedUntil) > this.now)
        return tell(p, '전투와 운반을 마쳐야 쉴 수 있습니다.')
      if ((f.restedUntil ?? 0) > this.now || (b.hp >= b.maxHp && b.mp >= b.maxMp)) return
      f.restedUntil = this.now + recoveryDelay
      stop(p)
      b.hp = b.maxHp
      b.mp = b.maxMp
      return tell(p, '유적에서 쉬었습니다. HP와 MP를 모두 회복했습니다.')
    }
    if (cmd.op === 'frontier') {
      const exit = nearEdge(b.zone, b, 0.45)
      if (exit?.warn && exit.to === cmd.zone) {
        const next = { x: b.x + exit.dx * 0.5, z: b.z + exit.dz * 0.5 }
        if (surface(b.zone, next.x, next.z) && crossingAt(b.zone, next)?.to === exit.to)
          this.crossField(p, exit, next, true)
      }
      return
    }
    if (cmd.op === 'inspect') return advanceDuty(p, cmd.zone, this.now, 'visit', cmd.step)
    if (cmd.op === 'booth') return buyAtBooth(p, this.now, cmd.slot)
    if (cmd.op === 'enlist' || cmd.op === 'collect' || cmd.op === 'supply')
      return campAction(p, this.now, cmd.op, cmd.zone, cmd.op === 'supply' ? cmd.shift : undefined)
    if (cmd.op === 'graduate') {
      const rank = f.rank ?? 0
      if (b.zone || rank >= 5 || b.level < ranks[rank] || (f.practiceHits ?? 0) < goal(rank)) return
      f.rank = rank + 1
      f.practiceHits = 0
      if (f.rank === 5) b.badge = titles[b.job]
      return tell(p, jobs[b.job].name + ' 숙련 ' + f.rank + '단계 달성')
    }
    if (cmd.op === 'road') {
      if (land(b.zone) && land(cmd.zone)) return tell(p, '지상 표지는 목적지까지 길을 안내합니다.')
      const exit = nearRoad(b, this.ballot.view(this.owners.get(b.id) ?? b.id, this.now).active, this.now)
      if (!exit || exit.zone !== cmd.zone) return tell(p, '통로 표지에서 2.5m 안으로 다가가세요.')
      const from = b.zone
      this.travel(p, cmd.zone)
      if (b.zone !== cmd.zone) return
      b.x = -exit.x * 0.86
      b.z = exit.z * 0.86
      this.explore(p, from)
      return
    }
    if (cmd.op === 'return' || cmd.op === 'rescue') {
      if (b.carrying || b.zone === 0 || b.zone === 17 || p.detainedUntil > this.now) return
      const rescue = cmd.op === 'rescue',
        other = rescue ? this.players.get(cmd.id) : undefined
      if (rescue && (!other?.online || !this.canRescue(p, other)))
        return tell(p, '쓰러진 동료의 3m 안에서 구조 키트를 사용하세요.')
      if ((rescue ? (f.kits ?? 1) : (f.disks ?? 1)) < 1)
        return tell(p, '중앙홀의 훈련실에서 소모품을 구매하세요.')
      stop(p)
      f.channel = { op: cmd.op, id: other?.body.id ?? b.id, until: this.now + (rescue ? 5000 : 4000) }
      return
    }
    if (cmd.op === 'practice' && !b.zone && !this.desk.opponent(p, this.now)) {
      const source = this.mobs.find((m) => m.zone === cmd.index + 1 && m.body.boss)!
      const mob: Mob = {
        ...source,
        zone: 0,
        threat: new Map(),
        body: {
          ...source.body,
          id: 'sim-' + b.id,
          hp: source.body.maxHp,
          x: 0,
          z: -3,
          hazard: undefined,
          stunUntil: 0,
        },
        home: { x: 0, z: -3 },
        nextSkill: this.now + 1000,
        phase: 0,
        attackReady: 0,
        respawnAt: 0,
      }
      stop(p)
      closeStall(p)
      this.trades.cancel(b.id)
      this.desk.leave(p)
      this.spar.set(b.id, { mob, original: combatState(p), start: this.now })
      b.cds.fill(0)
      b.guardUntil = b.traitAt = p.attackReady = p.skillReady = p.hasteUntil = p.slowUntil = p.immuneUntil = 0
      mob.threat.set(b.id, { damage: 1, lastHit: this.now })
      b.hp = b.maxHp
      b.mp = b.maxMp
      f.practice = cmd.index
      b.x = 0
      b.z = 4
      return tell(p, mob.body.name + ' 잔상전 · 전리품과 사망 손실이 없습니다.')
    }
    this.desk.act(p, cmd, this.players, this.now, this.social)
  }
  private canRescue(p: Player, q: Player) {
    return (
      q.online &&
      !q.body.hp &&
      (q.body.downUntil ?? 0) > this.now &&
      q.body.zone === p.body.zone &&
      distance(p.body, q.body) <= 3 &&
      q !== p &&
      !blocked(q, p.body.id)
    )
  }
  private channel(p: Player) {
    const f = p.body.field!,
      action = f.channel!
    const other = this.players.get(action.id)
    if (!p.body.hp || !other || (action.op === 'rescue' && !this.canRescue(p, other))) {
      delete f.channel
      return tell(p, '작업이 취소되었습니다.')
    }
    if (action.until > this.now) return
    delete f.channel
    if (action.op === 'return') {
      if (p.body.carrying || p.detainedUntil > this.now) return
      f.disks = (f.disks ?? 1) - 1
      this.travel(p, 0, true)
      return
    }
    const b = other.body
    f.kits = (f.kits ?? 1) - 1
    b.hp = Math.ceil(b.maxHp * 0.25)
    b.downUntil = 0
    b.shieldUntil = this.now + 8000
    tell(other, p.body.name + ' 님이 구조했습니다. 8초간 부활 보호')
    tell(p, b.name + ' 구조 완료 · 구조 키트 −1')
    this.seasons.rescue(p, b.id, this.now)
  }
  private endSpar(p: Player, clear = false) {
    const b = p.body,
      s = this.spar.get(b.id)
    if (!s) return
    stop(p)
    const f = (b.field ??= {})
    const i = f.practice!
    if (clear) {
      const best = (f.best ??= Array(8).fill(0))
      const elapsed = Math.max(1, this.now - s.start)
      best[i] = Math.min(elapsed, best[i] || Infinity)
      tell(p, '잔상 격파 · ' + (elapsed / 1000).toFixed(1) + '초')
    } else tell(p, '잔상전 종료 · 훈련실에서 다시 도전하세요.')
    delete f.practice
    Object.assign(b, s.original.body)
    Object.assign(p, s.original.timers)
    this.spar.delete(b.id)
  }
  private reinforce(zone: number) {
    const template = this.mobs.find((m) => m.zone === zone && !m.body.boss)
    if (!template) return
    for (const x of [-9, 9]) {
      const home = { x, z: 3 }
      const b = template.body
      this.mobs.push({
        ...template,
        home,
        body: { ...b, ...home, id: 'extra-' + zone + '-' + x, name: '증원 ' + b.name, hp: b.maxHp },
        threat: new Map(),
        vanishes: this.now + 600000,
      })
    }
    this.broadcast(areas[zone - 1].name + ' 장치 이상 · 증원 병력이 출현했습니다.')
  }
  private special(m: Mob, foe: Player, strikes: Strike[]) {
    const b = m.body,
      h = b.hazard
    const index = foe.body.field?.practice ?? (m.zone - 1) % 8
    if (h) {
      if (h.until > this.now) return true
      delete b.hazard
      b.attackAt = this.now
      const alone = m.zone === 0
      let hit = false
      for (const p of this.players.values()) {
        if (
          p.body.zone !== m.zone ||
          !p.online ||
          !p.body.hp ||
          (alone && p !== foe) ||
          (m.zone !== driveZone && !m.threat.has(p.body.id))
        )
          continue
        if (!danger(h, p.body)) contribute(m, p, 3, 1, this.now)
        if (danger(h, p.body)) {
          hit = true
          strikes.push({
            from: m,
            to: p,
            skill: {
              kind: index === 2 ? 'slow' : index === 0 ? 'stun' : 'hit',
              range: 0,
              mp: 0,
              cd: 0,
              power: 1.85,
              name: h.name,
              desc: '',
              level: 1,
            },
          })
        }
      }
      if (!hit || (index === 3 && h.beat % 4 === 3)) {
        b.stunUntil = this.now + (index === 0 ? 5000 : 2300)
        tell(foe, '회피 성공 · ' + b.name + '의 약점이 드러났습니다.')
      }
      m.nextSkill =
        this.now +
        (m.zone === driveZone
          ? this.drive.step === 'overclock'
            ? 1600
            : 3000
          : index === 4 && h.beat % 2 === 0
            ? 350
            : index === 3
              ? 1400
              : 5000)
      return true
    }
    if (!m.nextSkill) m.nextSkill = this.now + 1700
    if (this.now < m.nextSkill) return false
    if (index === 1 && m.zone !== driveZone) approach(foe.body, b, 1.7, foe.body.zone)
    b.hazard =
      m.zone === driveZone
        ? drivePattern(m, foe, m.phase ?? 0, this.now)
        : pattern(index, b, foe.body, m.phase ?? 0, this.now)
    m.phase = (m.phase ?? 0) + 1
    return true
  }

  private placeAtEntrance(p: Player) {
    const zone = p.body.zone
    const occupied = [...this.players.values()]
      .filter((q) => q !== p && q.body.zone === zone && visible(q, this.now))
      .map((q) => q.body)
    // Spread avatars out just enough to make each name and click target visible.
    for (let row = 0; row < 6; row++) {
      for (const col of [0, 1, -1, 2, -2, 3, -3]) {
        const point = { x: col * 1.6, z: (zone ? 10 : 4) + row * 1.6 }
        if (!occupied.some((q) => distance(q, point) < 1.5)) {
          Object.assign(p.body, point)
          return
        }
      }
    }
    p.body.x = 0
    p.body.z = zone ? 10 : 4
  }

  private explore(p: Player, from: number) {
    const b = p.body,
      f = (b.field ??= {})
    if (b.zone > 0 && !((f.routes ?? 0) & (1 << b.zone))) {
      f.routes = (f.routes ?? 0) | (1 << b.zone)
      b.credits += 30
      gainXp(b, 15)
      tell(p, zones[from] + ' 출발 · 첫 도보 탐사 +15 XP · +30 Cr')
    }
  }
  private crossField(p: Player, edge: Border, next: Point, confirmed = false) {
    const b = p.body,
      from = b.zone
    const { angle } = b
    const { dest, driving } = p
    if (
      this.spar.has(b.id) ||
      b.carrying ||
      p.detainedUntil > this.now ||
      p.pvpUntil > this.now ||
      (b.shieldUntil ?? 0) > this.now
    ) {
      stop(p)
      return
    }
    if (edge.warn && !confirmed) {
      stop(p)
      return
    }
    this.travel(p, edge.to)
    if (b.zone !== edge.to) return
    const delta = offset(from, edge.to)
    b.x = next.x - delta.x
    b.z = next.z - delta.z
    b.angle = angle
    p.driving = driving
    if (dest) p.dest = { x: dest.x - delta.x, z: dest.z - delta.z }
    this.explore(p, from)
  }

  private travel(p: Player, zone: number, reviving = false) {
    const b = p.body
    if (!Number.isInteger(zone) || zone < 0 || zone >= zones.length) return
    if (zone === driveZone && b.level < driveLevel)
      return tell(p, '영번 드라이브는 30레벨부터 입장할 수 있습니다.')
    this.ground.delete(p)
    if (zone === 17 && !this.social.canSiege(b.id))
      return tell(p, '길드 가입 후 부트 성채에 입장할 수 있습니다.')
    if (b.carrying) return tell(p, '운반 중에는 이동 단말을 이용할 수 없습니다.')
    const until = Math.max(p.pvpUntil, p.detainedUntil)
    if (!reviving && this.now < until)
      return tell(p, '지역 이동 대기 ' + Math.ceil((until - this.now) / 1000) + '초')
    stop(p)
    closeStall(p)
    this.desk.finish(p)
    this.desk.unlink(b.id)
    const f = (b.field ??= {})
    if (zone > 0 && zone < 17) f.visited = (f.visited ?? 0) | (1 << zone)
    this.trades.cancel(b.id)
    for (const m of this.mobs) m.threat.delete(b.id)
    p.pveAt = undefined
    if (b.zone !== zone) this.resetSpeech(b.id)
    b.zone = zone
    questVisit(p)
    b.angle = zone ? Math.PI : 0
    this.placeAtEntrance(p)
    tell(
      p,
      zones[zone] +
        (zone === 17
          ? ' · 다른 길드와 거점을 다투세요.'
          : isPvP(zone)
            ? ' · 분쟁 지역입니다. 선공 시 범죄 점수가 부과됩니다.'
            : ' · 보호 지역입니다.'),
    )
  }

  private target(p: Player, id: string, hostile: boolean): Fighter | undefined {
    const practice = this.spar.get(p.body.id)?.mob
    if (practice) return id === practice.body.id && practice.body.hp > 0 ? practice : undefined
    if (p.body.zone === driveZone && (hostile || (id === 'drive-core' && this.drive.step === 'shield')))
      return
    if (p.body.zone === 17 && id.startsWith('guard-')) return this.social.guard(p.body.id, id)
    const q = this.players.get(id)
    if (q) {
      if (
        hostile &&
        q !== p &&
        p.body.zone === q.body.zone &&
        (p.body.zone === 17
          ? this.social.siegeFoes(p.body.id, id)
          : this.desk.opponent(p, this.now) === id ||
            this.social.warFoes(p.body.id, id, p.body.zone, this.now) ||
            (isPvP(p.body.zone) && !this.social.sameParty(p.body.id, id))) &&
        (q.body.shieldUntil ?? 0) <= this.now &&
        !this.spar.has(id) &&
        q.body.hp > 0 &&
        visible(q, this.now)
      )
        return q
      return
    }
    return this.mobs.find((m) => m.zone === p.body.zone && m.body.id === id && m.body.hp > 0)
  }

  private cast(p: Player, i: number, skill: Skill) {
    p.body.mp -= skill.mp
    p.body.cds[i] = this.now + skill.cd * 1000
    p.skillReady = this.now + 500
    p.body.attackAt = this.now
    p.body.effect = skill.kind
    p.body.hitId = undefined
    tell(p, skill.name + ' 발동')
  }

  private aim(p: Player, cmd: Extract<Cmd, { type: 'skill' | 'attack' }>) {
    const b = p.body
    if (cmd.type === 'skill') {
      if (!Number.isInteger(cmd.index)) return
      const base = jobs[b.job].skills[cmd.index]
      if (!base) return
      const skill = gearSkill(b, base)
      if (skill.level > b.level) return tell(p, '레벨 ' + skill.level + '부터 배울 수 있습니다.')
      if (p.skillReady > this.now || b.cds[cmd.index] > this.now) return
      if (b.mp < skill.mp) return tell(p, 'MP가 부족합니다.')
      switch (skill.kind) {
        case 'guard':
          b.guardUntil = this.now + 5000
          break
        case 'haste':
          p.hasteUntil = this.now + 5000
          break
        case 'heal': {
          const ally = this.players.get(cmd.id)
          const patient = ally && ally !== p ? ally : p
          const h = patient.body
          if (
            patient !== p &&
            (!this.social.sameParty(b.id, h.id) ||
              !patient.online ||
              !h.hp ||
              b.zone !== h.zone ||
              distance(b, h) > 10 ||
              blockedShot(b.zone, b, h) ||
              this.spar.has(h.id) ||
              this.spar.has(b.id) ||
              this.desk.opponent(p, this.now) ||
              this.desk.opponent(patient, this.now) ||
              (h.shieldUntil ?? 0) > this.now ||
              (b.zone === 17 && this.social.siegeFoes(b.id, h.id)))
          )
            return tell(p, '10m 안의 같은 파티원만 회복할 수 있습니다.')
          if (h.hp === h.maxHp) return tell(p, '생명력이 가득 찼습니다.')
          if (h.hp < h.maxHp && patient.combatUntil > this.now && patient.pveAt !== undefined)
            p.pveAt = this.now
          if (b.job === 3) this.train(p)
          if (patient !== p) {
            p.combatUntil = Math.max(p.combatUntil, patient.combatUntil)
            p.pvpUntil = Math.max(p.pvpUntil, patient.pvpUntil)
            tell(patient, b.name + ' · ' + skill.name + ' 회복')
          }
          const was = h.hp
          h.hp = Math.min(
            h.maxHp,
            h.hp +
              Math.round(
                weaponPower(b) *
                  skill.power *
                  (master(b) && b.job === 3 ? 1.25 : 1) *
                  (1 + bootBonus(h).heal + gearBonus(h).heal + growth(h).heal),
              ),
          )
          if (b.zone === driveZone) this.drive.support(p, patient, h.hp - was, this.now)
          if (patient !== p)
            for (const boss of this.mobs)
              if (boss.zone === b.zone && boss.body.boss && boss.threat.has(h.id))
                contribute(boss, p, 1, h.hp - was, this.now)
          break
        }
      }
      if (skill.range === 0) return this.cast(p, cmd.index, skill)
    }
    const foe = this.target(p, cmd.id, cmd.pvp === true)
    if (!foe)
      return tell(p, cmd.type === 'skill' ? '공격할 대상을 선택하세요.' : '공격할 수 없는 대상입니다.')
    // Refreshing basic attack on the same enemy leaves an armed shot intact.
    if (cmd.type === 'skill' || b.target !== cmd.id) {
      clearSkill(p)
      if (cmd.type === 'skill') p.queuedSkill = cmd.index
    }
    b.target = cmd.id
    p.hostile = cmd.pvp === true
    p.chasing = !(p.driving || p.tap || p.dest)
    if (!p.chasing) this.manual(p, foe)
  }

  // Releasing keys or reaching a waypoint must not turn a retreat into pursuit.
  // Only a new attack issued at rest enables automatic approach again.
  private manual(p: Player, foe?: Fighter) {
    p.chasing = false
    if (p.queuedSkill === undefined || p.queuedUntil !== undefined) return
    p.queuedUntil = this.now + 3000
    const skill = gearSkill(p.body, jobs[p.body.job].skills[p.queuedSkill])
    const target = foe ?? this.target(p, p.body.target, p.hostile)
    if (target && distance(p.body, target.body) > skill.range + 0.001)
      tell(p, skill.name + ' · 사거리 ' + skill.range + 'm 안에 들어오면 발동합니다. (3초)')
  }

  tick(now: number) {
    if (now < this.now) return
    this.now = now
    const strikes: Strike[] = []
    const active: Player[] = []
    for (const p of this.players.values()) {
      if (p.queuedSkill !== undefined && p.queuedUntil !== undefined && p.queuedUntil <= now) {
        tell(p, jobs[p.body.job].skills[p.queuedSkill].name + ' · 대기 시간이 지나 취소했습니다.')
        clearSkill(p)
      }
      if (!p.online && p.leaveAt > 0 && p.leaveAt <= now) {
        p.leaveAt = 0
        this.drop(p)
      }
      if (visible(p, now)) active.push(p)
    }
    if (this.diskReady && this.diskReady <= now) {
      this.disk = { ...diskOrigin }
      this.diskReady = 0
    }
    if (now >= this.nextSecond) {
      this.nextSecond = now + 1000
      for (const [id, line] of this.speech) if (line.until <= now) this.speech.delete(id)
      this.maintain(active)
      if (this.mobs.some((m) => m.vanishes && m.vanishes <= now))
        this.mobs = this.mobs.filter((m) => !m.vanishes || m.vanishes > now)
      const zone = this.seasons.tick(this.players, now)
      if (zone) this.reinforce(zone)
    }
    if (!this.drive.fighting || now >= this.drive.until) this.advanceDrive(now, active)
    for (const p of active) if (p.online && awake(p, now)) this.walk(p)
    this.ballot.tick(now)
    this.social.tick(this.players, now)
    this.vault.tick(this.players, this.social, now)
    this.market.tick(this.players, now)
    this.trades.tick(now)
    // Select all strikes before changing HP, so the order of join does not
    // cancel a lethal counterattack already due on the same simulation step.
    for (const [p, point] of this.ground) {
      this.ground.delete(p)
      const b = p.body,
        i = point.index,
        s = gearSkill(b, jobs[b.job].skills[i])
      if (
        !p.online ||
        !awake(p, now) ||
        b.level < s.level ||
        p.skillReady > now ||
        b.cds[i] > now ||
        b.mp < s.mp ||
        s.kind !== 'aoe'
      )
        continue
      if (distance(b, point) > s.range || blockedShot(b.zone, b, point)) {
        tell(p, '지면 조준 · 사거리 또는 엄폐물을 확인하세요.')
        continue
      }
      const targets = this.mobs
        .filter(
          (m) =>
            m.zone === b.zone &&
            m.body.hp > 0 &&
            distance(point, m.body) <= (b.job === 7 && master(b) ? 6 : 4) &&
            !blockedShot(b.zone, point, m.body),
        )
        .sort((a, c) => distance(point, a.body) - distance(point, c.body))
        .slice(0, 5)
      if (!targets.length) {
        tell(p, '지면 조준 · 범위 안에 몬스터가 없습니다.')
        continue
      }
      clearSkill(p)
      this.cast(p, i, s)
      b.hitId = targets[0].body.id
      p.attackReady = now + 1200
      for (const to of targets) strikes.push({ from: p, to, skill: s })
    }
    for (const p of active) if (p.online && awake(p, now) && p.body.target) this.strike(p, strikes)
    for (const m of this.mobs) this.monster(m, strikes)
    for (const m of this.social.guards()) this.monster(m, strikes)
    for (const spar of this.spar.values()) this.monster(spar.mob, strikes)
    const defeated = new Set<Fighter>()
    for (const strike of strikes) {
      this.resolve(strike)
      if (!strike.to.body.hp) defeated.add(strike.to)
    }
    for (const unit of defeated) {
      for (const p of active) if (p.body.target === unit.body.id) clearTarget(p)
      if (unit.body.hp > 0) continue
      if (isPlayer(unit)) this.death(unit)
      else if (unit.zone === driveZone) {
        unit.threat.clear()
        delete unit.body.hazard
      } else if (unit.body.id.startsWith('guard-')) {
        unit.respawnAt = this.now + 20000
        unit.threat.clear()
      } else if (unit.zone === 0) {
        const p = this.players.get(unit.body.id.slice(4))
        if (p) this.endSpar(p, true)
      } else this.reward(unit)
    }
    for (const p of active) if (p.online && p.body.field?.channel) this.channel(p)
    if (this.drive.fighting) this.advanceDrive(now, active)
    this.escort.tick(this.players, now)
  }

  private advanceDrive(now: number, active: Player[]) {
    const roster = this.drive.units
    this.drive.tick(now, active)
    if (this.drive.units !== roster) {
      this.mobs = this.mobs.filter((m) => m.zone !== driveZone).concat(this.drive.units)
      for (const p of active)
        if (p.body.zone === driveZone && p.body.target && !this.target(p, p.body.target, false))
          clearTarget(p)
    }
  }
  private maintain(active: Player[]) {
    for (const ledger of [this.crimes, this.restricted]) {
      for (const [id, until] of ledger) if (until <= this.now) ledger.delete(id)
    }
    this.incidents = this.incidents.filter((h) => h.time + 15000 > this.now)
    for (const p of active) {
      const b = p.body
      if (!p.online || !b.hp) continue
      if (this.now >= p.combatUntil) {
        b.hp = Math.min(
          b.maxHp,
          b.hp + Math.ceil(b.maxHp * 0.045 * (1 + bootBonus(b).heal + gearBonus(b).heal + growth(b).heal)),
        )
        b.mp = Math.min(
          b.maxMp,
          b.mp +
            5 +
            bootBonus(b).mana +
            (Math.floor(this.now / 1000) % 5 === 0 ? (b.field?.stats?.[1] ?? 0) : 0),
        )
      } else {
        b.mp = Math.min(b.maxMp, b.mp + 1 + bootBonus(b).mana)
        if (b.crime && p.pvpUntil <= this.now) {
          p.activeHuntMs += 1000
          if (p.activeHuntMs >= 600_000) {
            b.crime = Math.max(0, b.crime - 5)
            b.bounty = b.crime * 10
            p.activeHuntMs = 0
          }
        }
      }
    }
  }

  private walk(p: Player) {
    const b = p.body
    if (p.driving && this.now >= (p.driveUntil || 0)) p.driving = undefined
    const axis = p.driving ?? p.tap
    p.tap = undefined
    const target = p.chasing && !axis && !p.dest ? this.target(p, b.target, p.hostile) : undefined
    const point = axis ? { x: b.x + axis.x * 4, z: b.z + axis.z * 4 } : (p.dest ?? target?.body)
    if (!point) return
    face(b, point)
    const range = target
      ? p.queuedSkill === undefined
        ? jobs[b.job].range
        : gearSkill(b, jobs[b.job].skills[p.queuedSkill]).range
      : 0
    const remaining = distance(b, point) - range
    if (remaining > 0) {
      const speed =
        walkSpeed(
          b.race,
          p.hasteUntil > this.now,
          p.slowUntil > this.now,
          !!b.carrying,
          bootBonus(b).speed + gearBonus(b).speed,
          b.walking,
        ) * growth(b).speed
      const prior = { x: b.x, z: b.z }
      approach(b, point, Math.min(remaining, speed * 0.05), b.zone)
      if (b.zone === 17) this.social.gate(b, prior)
      const edge = land(b.zone) ? crossingAt(b.zone, b) : undefined
      if (edge) {
        const next = { x: b.x, z: b.z }
        Object.assign(b, prior)
        // A hasted run may cover more than the confirmation radius in one tick.
        if (edge.warn) {
          const dx = next.x - prior.x,
            dz = next.z - prior.z
          const gap = edge.reach - edge.dx * prior.x - edge.dz * prior.z
          const t = Math.max(0, Math.min(1, (gap - 0.001) / (dx * edge.dx + dz * edge.dz)))
          b.x += dx * t
          b.z += dz * t
        }
        if (axis || p.dest) return this.crossField(p, edge, next)
        return
      }
      if (p.dest && distance(prior, b) < 1e-6) p.dest = undefined
    }
    if (p.dest && distance(b, p.dest) < 0.00001) p.dest = undefined
  }

  private strike(p: Player, strikes: Strike[]) {
    const b = p.body
    const to = this.target(p, b.target, p.hostile)
    if (!to) return clearTarget(p)
    face(b, to.body)
    const d = distance(b, to.body)
    if (blockedShot(b.zone, b, to.body)) {
      clearTarget(p)
      return tell(p, '엄폐물에 막혔습니다. 옆으로 이동해 다시 조준하세요.')
    }
    const skillIndex = p.queuedSkill
    let skill: Skill | undefined
    if (skillIndex !== undefined) {
      const queued = gearSkill(b, jobs[b.job].skills[skillIndex])
      if (b.mp < queued.mp) {
        clearSkill(p)
        tell(p, 'MP가 부족합니다.')
      } else if (d <= queued.range + 0.001 && p.skillReady <= this.now && b.cds[skillIndex] <= this.now) {
        skill = queued
        this.cast(p, skillIndex, skill)
        clearSkill(p)
        if (skill.kind === 'blink') {
          const prior = { x: b.x, z: b.z }
          approach(b, to.body, d - 1.3, b.zone)
          if (b.zone === 17) this.social.gate(b, prior)
        }
      }
    }
    if (!skill && (p.attackReady > this.now || d > jobs[b.job].range + 0.001)) return
    p.attackReady = this.now + 1200
    b.attackAt = this.now
    b.hitId = to.body.id
    b.effect = skill?.kind
    strikes.push({ from: p, to, skill, illegal: isPlayer(to) && !wanted(to, this.now) })
    if (skill?.kind === 'aoe') {
      // Never pull neutral players into an attack intended for a monster.
      const nearby = (
        b.zone === 17 ? this.social.guards().filter((m) => this.social.guard(b.id, m.body.id)) : this.mobs
      )
        .filter(
          (m) =>
            m !== to &&
            m.zone === b.zone &&
            m.body.hp > 0 &&
            !blockedShot(b.zone, to.body, m.body) &&
            distance(to.body, m.body) <= (b.job === 7 && master(b) ? 6 : 4),
        )
        .sort((a, c) => distance(a.body, to.body) - distance(c.body, to.body))
      for (const m of nearby.slice(0, 4)) strikes.push({ from: p, to: m, skill })
    }
  }

  private monster(m: Mob, strikes: Strike[]) {
    const b = m.body
    if (
      m.zone === driveZone &&
      (!b.hp || !this.drive.fighting || b.variant === 2 || (b.boss && this.drive.step === 'shield'))
    )
      return
    if (!b.hp) {
      if (
        b.boss &&
        !m.warned &&
        m.respawnAt > this.now &&
        m.respawnAt - this.now <= ((m.zone - 1) % 8 >= 5 ? 600000 : 300000) &&
        (m.zone - 1) % 8 >= 2
      ) {
        m.warned = true
        this.broadcast(
          b.name +
            ' 출현 예고 · ' +
            zones[m.zone] +
            ' 약 ' +
            Math.ceil((m.respawnAt - this.now) / 60000) +
            '분 후',
        )
      }
      if (m.respawnAt <= this.now) {
        resetBeast(m)
        b.hp = b.maxHp
        b.x = m.home.x
        b.z = m.home.z
        m.respawnAt = m.attackReady = m.immuneUntil = m.slowUntil = 0
        b.stunUntil = b.attackAt = 0
      }
      return
    }
    if (!awake(m, this.now)) return
    let target: Player | undefined
    let highest = 0
    for (const [id, record] of m.threat) {
      const p = this.players.get(id)
      if (
        !p ||
        !p.body.hp ||
        !visible(p, this.now) ||
        p.body.zone !== m.zone ||
        distance(p.body, m.home) > 25 ||
        record.lastHit + 12_000 < this.now
      ) {
        m.threat.delete(id)
      } else if (record.damage > highest) {
        highest = record.damage
        target = p
      }
    }
    if (m.zone === driveZone && !target) {
      let best = Infinity
      for (const p of this.players.values())
        if (p.online && p.body.zone === driveZone && p.body.hp > 0) {
          const d = distance(b, p.body)
          if (d < best) {
            target = p
            best = d
          }
        }
      if (!target) {
        delete b.hazard
        return
      }
    }
    if (!target) {
      resetBeast(m)
      delete b.hazard
      m.nextSkill = 0
      approach(b, m.home, 0.18, m.zone)
      if (distance(b, m.home) < 0.1) {
        b.hp = b.maxHp
        resetBattle(m)
      }
      return
    }
    face(b, target.body)
    if (b.boss && m.zone !== 17 && this.special(m, target, strikes)) return
    const d = distance(b, target.body)
    const range = b.boss ? 2.9 : 1.7
    if (d > range) {
      const prior = { x: b.x, z: b.z }
      approach(
        b,
        target.body,
        (m.slowUntil > this.now ? 0.6 : 1) * (b.boss ? 0.18 : 0.145) * beastStride(m, target, this.now),
        m.zone,
      )
      if (m.zone === 17) this.social.gate(b, prior)
    } else if (this.now >= m.attackReady) {
      m.attackReady = this.now + (b.boss ? 1350 : 1650)
      b.attackAt = this.now
      b.hitId = target.body.id
      strikes.push({ from: m, to: target })
    }
  }

  private resolve({ from, to, skill, illegal }: Strike) {
    const a = from.body
    const b = to.body
    if (b.hp <= 0 || (b.shieldUntil ?? 0) > this.now) return
    if (isPlayer(to)) {
      if (to.body.zone === 17) this.social.damage(b.id)
      if (to.body.field?.channel) {
        delete to.body.field.channel
        tell(to, '피격으로 작업이 중단되었습니다.')
      }
    }
    const pvp = isPlayer(from) && isPlayer(to)
    let power = isPlayer(from) ? weaponPower(from.body) : from.strength
    if (
      isPlayer(from) &&
      !isPlayer(to) &&
      from.body.field?.mentor &&
      from.body.level - b.level >= 8 &&
      to.zone > 0 &&
      to.zone < 17
    ) {
      const hero = from.body
      const helping = this.social.groups(hero.id).some((id) => {
        const q = this.players.get(id)
        return (
          q?.online &&
          q.body.hp > 0 &&
          q.body.zone === to.zone &&
          hero.level - q.body.level >= 8 &&
          distance(q.body, b) <= 30
        )
      })
      if (helping) power = weaponPower({ ...hero, level: b.level + 2 })
    }
    if (
      isPlayer(from) &&
      isPlayer(to) &&
      !skill &&
      isPvP(to.body.zone) &&
      from.pvpUntil > this.now &&
      to.pvpUntil > this.now &&
      this.incidents.some((h) => h.attacker === a.id && h.victim === b.id && h.time + 15000 > this.now)
    ) {
      const chance = Math.min(
        1,
        Math.max(
          0.7,
          0.92 +
            (from.body.level - to.body.level) * 0.005 +
            ((from.body.field?.stats?.[2] ?? 0) - (to.body.field?.stats?.[4] ?? 0)) * 0.01,
        ),
      )
      if (Math.random() >= chance) {
        tell(from, b.name + ' 회피')
        tell(to, a.name + '의 공격 회피')
        return
      }
    }
    if (isPlayer(from)) {
      const hero = from.body,
        d = distance(hero, b)
      power *= multiplier(hero, skill?.kind ?? '', d, this.now, from.hasteUntil)
      if (hero.job === 9 && master(hero) && skill?.kind === 'blink')
        hero.guardUntil = Math.max(hero.guardUntil ?? 0, this.now + 2000)
      if (
        !isPlayer(to) &&
        [
          false,
          d >= 8,
          skill?.kind === 'aoe',
          false,
          skill?.kind === 'blink',
          hero.hp <= hero.maxHp * 0.7,
          from.hasteUntil > this.now,
          skill?.kind === 'aoe',
          skill?.kind === 'drain',
          skill?.kind === 'blink',
        ][hero.job]
      )
        this.train(from)
    }
    if (isPlayer(to) && to.body.job === 0 && (b.guardUntil ?? 0) > this.now) {
      if (!isPlayer(from)) this.train(to)
      if (master(to.body)) power *= 0.85
    }
    const perks = isPlayer(from) ? growth(from.body) : undefined
    const defense = (isPlayer(to) ? armor(to.body) : b.level * 2) * (1 - (perks?.pierce ?? 0))
    const critical = perks?.crit && Math.random() < perks.crit ? 1.5 : 1
    const mitigation = (b.guardUntil ?? 0) > this.now ? 0.5 : 1
    const hit = Math.max(
      1,
      Math.floor(
        (power *
          beastHit(from, to, this.now, this.mobs, skill) *
          critical *
          (skill?.power ?? 1) *
          (pvp ? 0.75 : 1) *
          mitigation *
          100) /
          (100 + defense),
      ),
    )
    const dmg = Math.min(b.hp, !isPlayer(to) && to.zone === driveZone ? this.drive.limit(to, hit) : hit)
    if (!dmg) return
    if (isPlayer(from) && !isPlayer(to) && to.zone === driveZone) this.drive.credit(from, dmg, this.now)
    b.hp -= dmg
    if (isPlayer(from) && !isPlayer(to)) contribute(to, from, 0, dmg, this.now)
    if (!isPlayer(from) && isPlayer(to)) contribute(from, to, 2, dmg * (mitigation < 1 ? 2 : 1), this.now)
    if (skill?.kind === 'drain' && a.hp > 0)
      a.hp = Math.min(
        a.maxHp,
        a.hp + Math.floor((dmg / 2) * (1 + (isPlayer(from) ? bootBonus(from.body).heal : 0))),
      )
    if (skill?.kind === 'slow') to.slowUntil = this.now + 3000
    if (skill?.kind === 'stun' && to.immuneUntil <= this.now) {
      b.stunUntil = this.now + 1000
      to.immuneUntil = this.now + 5000
    }
    if (isPlayer(from)) from.combatUntil = this.now + 8000
    if (isPlayer(to)) to.combatUntil = this.now + 8000
    if (isPlayer(from) && !isPlayer(to)) from.pveAt = this.now
    if (isPlayer(to) && !isPlayer(from)) to.pveAt = this.now
    if (!isPlayer(to)) {
      to.threat.set(a.id, { damage: (to.threat.get(a.id)?.damage ?? 0) + dmg, lastHit: this.now })
    } else if (isPlayer(from)) {
      this.desk.record(this.now, a.id, '공격 ' + dmg, b.id)
      if (this.desk.opponent(from, this.now) === b.id) return
      to.pvpUntil = from.pvpUntil = this.now + 15_000
      this.trades.cancel(a.id)
      this.trades.cancel(b.id)
      if (to.body.zone === 17) return
      if (this.escort.betray(a.id, b.id, this.players)) illegal = true
      else if (this.social.warFoes(a.id, b.id, to.body.zone, this.now)) return
      this.incidents.push({ attacker: a.id, victim: b.id, time: this.now, amount: dmg, illegal: !!illegal })
      if (illegal) {
        const incident = key(a.id, b.id)
        if ((this.crimes.get(incident) ?? 0) <= this.now) {
          a.crime = (a.crime ?? 0) + 10
          a.bounty = a.crime * 10
          tell(from, '시민 선공 · 범죄 +10 · 현상금 +100')
          tell(to, a.name + ' 님이 먼저 공격했습니다. 반격할 수 있습니다.')
        }
        from.redUntil = this.now + 90_000
        this.crimes.set(incident, from.redUntil)
      }
    }
  }

  private reward(m: Mob) {
    const recipients = new Map<Player, number>()
    for (const [id, h] of m.threat) {
      const p = this.players.get(id)
      if (
        !p?.online ||
        !p.body.hp ||
        p.body.zone !== m.zone ||
        h.lastHit + 12_000 < this.now ||
        recipients.has(p)
      )
        continue
      const party = [...this.players.values()].filter(
        (q) =>
          q !== p &&
          q.online &&
          q.body.hp > 0 &&
          q.body.zone === m.zone &&
          q.pveAt !== undefined &&
          q.pveAt + 20000 >= this.now &&
          distance(q.body, m.body) <= 30 &&
          (this.social.sameParty(id, q.body.id) || (!!m.body.boss && this.social.sameRaid(id, q.body.id))),
      )
      const multiplier = (1 + party.length * 0.15) / (party.length + 1)
      for (const member of [p, ...party]) recipients.set(member, multiplier)
    }
    // Threat map insertion order preserves the first active attacker until their claim expires.
    const first = recipients.keys().next().value?.body.id
    const turn = !m.body.boss ? this.social.nextLoot(first, [...recipients.keys()]) : undefined
    for (const [p, share] of recipients) {
      const b = p.body
      const level = b.level
      const bonus = bootBonus(b)
      const area = (m.zone - 1) % 8
      const factor = share * (m.body.boss ? 5 : 1) * (isDungeon(m.zone) ? 1.5 : 1)
      const loot = turn
        ? turn === b.id
        : m.body.boss || first === b.id || (first && this.social.sameParty(first, b.id))
      const credits = loot ? Math.ceil((28 + area * 8) * factor * (1 + bonus.gold)) : 0
      const ore = m.body.boss ? 4 : loot ? 1 : 0
      const gap = b.level - m.body.level
      const rate = !b.exhibit ? 1 : gap >= 15 ? 0 : gap >= 8 ? 0.5 : 1
      const extra = this.desk.ops.until > this.now ? this.desk.ops.boost : 0
      const xp = Math.ceil(
        (12 + area * 9) * rate * factor * (1 + bonus.xp + extra / 100 + this.ballot.bonus(m.zone)),
      )
      if (
        b.field?.mentor &&
        gap >= 8 &&
        [...recipients.keys()].some(
          (q) => q.body.level < b.level - 7 && this.social.sameParty(b.id, q.body.id),
        )
      )
        b.field.seals = (b.field.seals ?? 0) + 1
      b.credits += credits
      b.ore += ore
      if (m.zone === 1) b.kills++
      questKill(p, m)
      campKill(p, m.zone, this.now)
      mailKill(p, m.zone)
      this.seasons.kill(p, m, this.now)
      if (loot) {
        gearDrop(p, m.zone, !!m.body.boss)
        beastLoot(p, m)
      }
      gainXp(b, xp)
      tell(
        p,
        m.body.name +
          ' 처치 · +' +
          xp +
          ' XP' +
          (loot ? ' · +' + credits + ' 크레딧 · 광석 +' + ore : ' · 다른 수장원 우선권'),
      )
      if (b.level !== level) tell(p, '레벨 ' + b.level + ' 달성! 생명력과 마나가 회복되었습니다.')
      if (m.zone === 1 && b.kills === 3) tell(p, '중앙홀로 돌아가 부팅등을 전시하세요.')
    }
    if (m.body.boss) bonusDraw(m, this.now)
    m.threat.clear()
    const region = (m.zone - 1) % 8
    const mins =
      region < 2 ? 5 : region < 5 ? 25 + Math.floor(Math.random() * 11) : 60 + Math.floor(Math.random() * 31)
    delete m.body.hazard
    m.warned = false
    m.nextSkill = 0
    m.phase = 0
    m.respawnAt = this.now + (m.body.boss ? mins * 60000 : 12_000)
    if (m.body.boss) this.broadcast(m.body.name + ' 격파! ' + mins + '분 후 돌아옵니다.')
  }

  private drop(p: Player) {
    const b = p.body
    if (!b.carrying) return
    this.escort.finish(b.id, this.players, false)
    b.carrying = false
    this.disk = { x: b.x, z: b.z }
    this.broadcast('청색 디스켓이 사슬 늪에 떨어졌습니다.')
  }

  private death(victim: Player) {
    const b = victim.body
    if (this.spar.has(b.id)) return this.endSpar(victim)
    const duelist = this.desk.opponent(victim, this.now)
    if (duelist) {
      const other = this.players.get(duelist)
      if (other && !other.body.hp) {
        for (const q of [victim, other]) {
          stop(q)
          q.body.hp = 1
          tell(q, '모의 결투 무승부 · 동시 기절')
        }
        return this.desk.finish(victim)
      }
      if (other) {
        stop(other)
        tell(other, '모의 결투 승리!')
      }
      stop(victim)
      b.hp = 1
      this.desk.finish(victim)
      return tell(victim, '모의 결투 종료 · 패배')
    }
    stop(victim)
    const f = (b.field ??= {})
    delete f.channel
    const recent = this.incidents.some((h) => h.victim === b.id && h.time + 15000 >= this.now)
    const wantedDeath = (b.crime ?? 0) >= 50 || victim.redUntil > this.now
    const unsafe = isPvP(b.zone)
    const durability = unsafe ? (wantedDeath ? 5 : recent ? 1 : victim.pvpUntil > this.now ? 2 : 3) : 0
    const loss =
      unsafe && b.level < 50
        ? Math.min(
            b.xp,
            Math.ceil(b.nextXp * (wantedDeath ? 0.02 : recent || victim.pvpUntil > this.now ? 0 : 0.01)),
          )
        : 0
    b.xp -= loss
    wearGear(victim, durability)
    f.lastLoss = '경험치 −' + loss + ' · 내구도 −' + durability
    if (b.zone > 0 && b.zone !== 17) b.downUntil = this.now + 20000
    this.trades.cancel(b.id)
    this.drop(victim)
    const legal = new Map<string, number>(),
      unlawful = new Map<string, number>()
    for (const hit of this.incidents) {
      if (hit.victim !== b.id || hit.time + 15_000 <= this.now) continue
      const board = hit.illegal ? unlawful : legal
      board.set(hit.attacker, (board.get(hit.attacker) ?? 0) + hit.amount)
    }
    this.incidents = this.incidents.filter((h) => h.victim !== b.id)
    const top = (board: Map<string, number>) => {
      const best = [...board].sort((a, c) => c[1] - a[1])[0]
      return best && this.players.get(best[0])
    }
    const killer = top(unlawful)
    if (killer) {
      killer.body.crime = (killer.body.crime ?? 0) + 40
      killer.body.bounty = killer.body.crime * 10
      this.broadcast(killer.body.name + ' 님이 수배되었습니다. 현상금 ' + killer.body.bounty)
    }
    const hunter = top(legal)
    if (
      hunter &&
      this.owners.get(hunter.body.id) !== this.owners.get(b.id) &&
      !this.social.recent(hunter.body.id, b.id, this.now) &&
      !this.social.sameParty(hunter.body.id, b.id) &&
      !(
        this.social.canSiege(b.id) &&
        this.social.canSiege(hunter.body.id) &&
        !this.social.foes(b.id, hunter.body.id)
      )
    ) {
      const link = pair(hunter.body.id, b.id)
      const paid = bountyPayment(b.crime ?? 0, b.credits, (this.restricted.get(link) ?? 0) > this.now)
      if (paid) {
        hunter.body.credits += paid.pay
        b.credits -= paid.confiscate
        b.crime = b.bounty = victim.redUntil = victim.activeHuntMs = 0
        victim.detainedUntil = this.now + 90_000
        b.downUntil = 0
        for (const id of this.players.keys()) this.crimes.delete(key(b.id, id))
        this.restricted.set(link, this.now + 86_400_000)
        tell(hunter, '수배자 토벌 · +' + paid.pay + ' 크레딧')
        tell(victim, '수배 해제 · 90초간 중앙홀에서 대기합니다.')
      }
    }
    tell(victim, '쓰러졌습니다. 중앙홀에서 부활할 수 있습니다.')
  }
}
