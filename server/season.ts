import {
  calendar,
  day,
  validSeason,
  inReach,
  clockZones,
  type SeasonCmd,
  type SeasonState,
  type LetterBoard,
  type FestivalView,
} from '../shared/season.js'
import { areaIndex, areas } from '../shared/expedition.js'
import { npcs } from '../shared/catalog.js'
import { gainXp, type Mob, type Player } from './simActors.js'
import { gatherGear } from './gear.js'
import { tell } from './simTrade.js'
import type { Social } from './social.js'

type Players = Map<string, Player>
type Letter = { board: LetterBoard; participants: string[]; pins: [string, number][] }
const eight = () => areas.map(() => 0)
function create(now: number, late: boolean): SeasonState {
  const c = calendar(now)
  return {
    day: c.day,
    tickets: 1,
    task: -1,
    progress: 0,
    checks: 0,
    boxes: 0,
    rep: 0,
    regrow: eight(),
    surveyed: 0,
    sounds: 0,
    souvenirs: 0,
    rubbings: 0,
    demos: 0,
    wind: false,
    inbox: [],
    postAt: 0,
    away: 0,
    lastSeen: now,
    lastExhibit: -1,
    exhibits: 0,
    pigment: 0,
    sky: false,
    designs: 0,
    paint: 0,
    companion: false,
    mailbox: false,
    paper: 0,
    fragments: eight(),
    pity: eight(),
    prints: 0,
    season: c.season,
    late,
    score: 0,
    consent: false,
    rescued: 0,
  }
}
const blank = () => ({
  slot: -1,
  switches: 0,
  harvestUntil: 0,
  failed: false,
  moon: -1,
  clocks: 0,
  alignedUntil: 0,
  observers: [] as string[],
  market: -1,
  votes: [0, 0, 0],
  ballots: [] as [string, number][],
  letters: [] as Letter[],
  season: NaN,
  donors: areas.map(() => ''),
  records: [] as string[],
  helpers: [] as { name: string; count: number }[],
  rescues: [] as [string, string][],
  late: [] as string[],
  joined: [] as string[],
})
type Saved = ReturnType<typeof blank>
function advance(s: SeasonState, task: number, index: number) {
  if (s.task !== task || s.progress >= 2 || s.checks & (1 << index)) return
  s.checks |= 1 << index
  s.progress++
}
function grant(s: SeasonState, n: number) {
  s.score += n
  s.rep += n
}
export class Seasons {
  private f: Saved
  private owners = new Map<string, string>()
  constructor(
    saved?: Saved | null,
    private random = Math.random,
  ) {
    this.f = saved ? { ...blank(), ...structuredClone(saved) } : blank()
  }
  save() {
    return structuredClone(this.f)
  }
  private reset(now: number) {
    const c = calendar(now),
      f = this.f
    if (f.season !== c.season) {
      f.records = f.helpers.slice(0, 3).map((v) => v.name + ' · 구조 ' + v.count + '명')
      f.season = c.season
      f.helpers = []
      f.rescues = []
      f.late = []
      f.donors = areas.map(() => '')
    }
    if (f.slot !== c.slot) {
      f.slot = c.slot
      f.switches = 0
      f.harvestUntil = 0
      f.failed = false
    }
    if (c.eclipse && (f.moon !== c.moonStart || f.alignedUntil <= now)) {
      f.moon = c.moonStart
      f.clocks = 0
      f.alignedUntil = 0
      f.observers = []
    }
    if (c.marketStart !== f.market) {
      f.market = c.marketStart
      f.votes = [0, 0, 0]
      f.ballots = []
      f.letters = []
    }
    return c
  }
  private update(p: Player, now: number) {
    const b = p.body,
      c = calendar(now)
    const s = (b.season ??= create(now, false))
    if (s.season !== c.season) {
      s.season = c.season
      s.score = 0
      s.rescued = 0
      s.late = false
    }
    if (s.day < c.day) {
      s.tickets = Math.min(3, s.tickets + c.day - s.day)
      s.day = c.day
    }
    const display = (b.quests?.registered ?? 0) | (b.exhibit ? 1 : 0)
    for (let i = 0; i < 8; i++)
      if (display & ~s.exhibits & (1 << i)) {
        s.lastExhibit = i
        if (!this.f.donors[i]) this.f.donors[i] = b.name
      }
    s.exhibits = display
    s.rubbings |= b.quests?.bosses ?? 0
    s.souvenirs |= b.quests?.talked ?? 0
    return s
  }
  join(p: Player, now: number, owner: string) {
    const c = this.reset(now)
    this.owners.set(p.body.id, owner)
    if (!this.f.joined.includes(owner)) {
      this.f.joined.push(owner)
      if (c.week >= 4 && !p.body.season) this.f.late.push(owner)
    }
    if (!p.body.season) {
      p.body.season = create(now, this.f.late.includes(owner))
    }
    const s = this.update(p, now)
    if (now - s.lastSeen >= 14 * day) {
      s.away = Math.floor((now - s.lastSeen) / day)
      tell(p, '돌아오셨군요! 달력에 복귀 안내를 남겼습니다.')
    }
    s.lastSeen = now
  }
  leave(p: Player, now: number) {
    if (p.body.season) p.body.season.lastSeen = now
  }
  tick(players: Players, now: number) {
    const c = this.reset(now),
      f = this.f
    for (const p of players.values())
      if (p.online) {
        const s = this.update(p, now)
        if (s.lastSeen + 60000 <= now) s.lastSeen = now
      }
    if (!c.alarm && !f.harvestUntil && !f.failed) {
      f.failed = true
      if (now < c.start + 900000) return c.zone
    }
    return 0
  }
  view(p: Player, now: number): FestivalView {
    const c = this.reset(now),
      f = this.f,
      id = p.body.id
    return {
      ...c,
      switches: f.switches,
      harvestUntil: f.harvestUntil,
      clocks: f.clocks,
      alignedUntil: f.alignedUntil,
      votes: f.votes.slice(),
      voted: f.ballots.find(([owner]) => owner === (this.owners.get(id) ?? id))?.[1] ?? -1,
      letter: c.night
        ? f.letters.find((l) => l.participants.includes(id) && l.board.until > now)?.board
        : undefined,
      donors: f.donors.slice(),
      helpers: f.helpers.slice(0, 5),
      records: f.records.slice(),
    }
  }
  kill(p: Player, m: Mob, now: number) {
    const i = areaIndex(m.zone)
    if (i < 0 || p.body.zone !== m.zone) return
    const s = this.update(p, now)
    if (m.body.boss) {
      s.rubbings |= 1 << i
      return
    }
    if (m.body.variant !== 0 || s.prints & (1 << i)) return
    if (s.pity[i]++ >= 4 || this.random() < 0.25) {
      s.pity[i] = 0
      s.fragments[i]++
      tell(p, areas[i].name + ' 기록편 +1')
    }
  }
  talk(p: Player, i: number, now: number) {
    if (npcs[i]?.zone === p.body.zone && p.body.hp > 0) this.update(p, now).souvenirs |= 1 << i
  }
  rescue(p: Player, rescued: string, now: number) {
    this.reset(now)
    const id = p.body.id
    if (id === rescued || (this.owners.get(id) === this.owners.get(rescued) && this.owners.has(id))) return
    const s = this.update(p, now)
    if (s.task === 2) s.progress = 2
    if (!this.f.rescues.some(([a, b]) => a === id && b === rescued)) {
      this.f.rescues.push([id, rescued])
      s.rescued++
      this.ranking(p, s)
    }
  }
  private ranking(p: Player, s: SeasonState) {
    const name = p.body.name
    this.f.helpers = this.f.helpers.filter((h) => h.name !== name)
    if (s.consent && s.rescued) this.f.helpers.push({ name, count: s.rescued })
    this.f.helpers.sort((a, b) => b.count - a.count)
  }
  act(p: Player, cmd: SeasonCmd, players: Players, now: number, social: Social) {
    const b = p.body
    if (!p.online || b.hp <= 0 || !validSeason(cmd)) return
    const c = this.reset(now),
      s = this.update(p, now),
      f = this.f,
      id = b.id
    const index = 'index' in cmd ? cmd.index : 0,
      flag = 1 << index
    const z = b.zone,
      i = z - 1,
      field = z >= 1 && z <= 8
    const node = field && inReach(b, 0)
    const owner = this.owners.get(id) ?? id
    switch (cmd.op) {
      case 'choose':
        if (s.task < 0 && s.tickets > 0) {
          s.task = index
          s.progress = 0
          s.checks = 0
        }
        break
      case 'claim':
        if (z === 0 && s.task >= 0 && s.tickets > 0 && s.progress === 2) {
          s.task = -1
          s.progress = 0
          s.tickets--
          s.boxes++
          grant(s, 15)
          tell(p, '일일 의뢰 완료 · 공구 상자 +1 · 평판 +15')
        }
        break
      case 'open':
        if (s.boxes > 0 && z === 0) {
          s.boxes--
          b.ore += 3
          b.potions += 2
          s.pigment++
          tell(p, '광석 +3 · 붉은 앰풀 +2 · 안료 +1')
        }
        break
      case 'dummy':
        if (z === 1 && inReach(b, index + 1)) advance(s, 2, index)
        break
      case 'survey':
        if (!node) return
        advance(s, 0, i)
        if (!(s.surveyed & (1 << i))) {
          s.surveyed |= 1 << i
          const xp = 20 * Math.min(areas[i].level, b.level) * (s.late && b.level < 30 ? 1.5 : 1)
          gainXp(b, xp)
          tell(p, '첫 조사 완료 · 경험치 +' + xp)
        }
        break
      case 'gather':
        if (!node || s.regrow[i] > now || !gatherGear(p, z)) return
        s.regrow[i] = now + 300000
        advance(s, 1, i)
        break
      case 'wind':
        s.wind = !s.wind
        break
      case 'record':
        if (node && s.wind) s.sounds |= 1 << i
        break
      case 'print':
        if (!z && s.fragments[index] >= 5 && !(s.prints & flag)) {
          s.fragments[index] -= 5
          s.prints |= flag
          s.pigment++
          grant(s, 10)
        }
        break
      case 'demo':
        if (!z && !(s.demos & flag)) {
          if (cmd.choice !== index % 3) return tell(p, '시연 실패 · 다른 동작을 골라 보세요.')
          s.demos |= flag
          grant(s, 5)
        }
        break
      case 'read':
        s.away = 0
        break
      case 'consent':
        s.consent = !s.consent
        this.ranking(p, s)
        break
      case 'send': {
        const target = players.get(cmd.to)
        if (
          !target ||
          cmd.to === id ||
          !s.wind ||
          !(s.sounds & flag) ||
          now < s.postAt ||
          !social.view(id, players, now).guild?.members.some((m) => m.id === cmd.to)
        )
          return
        const receiver = this.update(target, now)
        receiver.inbox = [
          { from: b.name, message: cmd.choice, sound: index, sent: now },
          ...receiver.inbox.slice(0, 7),
        ]
        s.postAt = now + 60000
        tell(p, target.body.name + ' 님에게 엽서를 보냈습니다.')
        if (target.online) tell(target, '측량기가 새 엽서를 가져왔습니다.')
        break
      }
      case 'switch':
        if (z !== c.zone || !c.alarm || f.harvestUntil || !inReach(b, index + 1) || f.switches & flag) return
        f.switches |= flag
        if ((f.switches & (f.switches - 1)) !== 0) f.harvestUntil = now + 600000
        break
      case 'hidden':
        if (c.zone === z && node && f.harvestUntil > now && s.hidden !== c.slot && gatherGear(p, z, 2)) {
          s.hidden = c.slot
          s.pigment++
          grant(s, 10)
        }
        break
      case 'clock': {
        const j = clockZones.indexOf(z)
        if (!node || !c.eclipse || j < 0 || f.clocks === 7) return
        if (index !== c.beat) return tell(p, '달빛이 엇나갑니다. 표시된 박자를 찾아보세요.')
        if (!f.clocks) f.alignedUntil = now + 90000
        if (!f.observers.includes(id)) f.observers.push(id)
        f.clocks |= 1 << j
        if (f.clocks === 7)
          for (const viewer of f.observers) {
            const r = players.get(viewer)?.body.season
            if (!r || r.stamp === c.moonStart) continue
            r.sky = true
            r.stamp = c.moonStart
            grant(r, 20)
          }
        break
      }
      case 'wear':
        if (s.designs & flag) s.paint = index
        break
      default: {
        if (z !== 0 || !c.night) return
        if (cmd.op === 'vote') {
          if (f.ballots.some(([v]) => v === owner)) return
          f.ballots.push([owner, index])
          f.votes[index]++
          grant(s, 5)
        } else if (cmd.op === 'order') {
          if (s.ordered === c.marketStart || b.ore < 2) return
          b.ore -= 2
          s.pigment += 2
          s.ordered = c.marketStart
          grant(s, 10)
        } else if (cmd.op === 'dye') {
          if (s.pigment < 1 || s.designs & flag) return
          s.pigment--
          s.designs |= flag
          s.paint = index
        } else {
          const participants = social
            .view(id, players, now)
            .party?.members.filter((m) => m.online && m.zone === 0 && m.hp > 0)
            .map((m) => m.id) ?? [id]
          f.letters = f.letters.filter((l) => l.board.until > now)
          const existing = f.letters.find((l) => l.participants.includes(id))
          if (cmd.op === 'start') {
            if (existing || participants.some((a) => f.letters.some((l) => l.participants.includes(a))))
              return
            const file = Math.floor(this.random() * 3)
            f.letters.push({
              participants,
              pins: [],
              board: {
                until: now + 480000,
                round: 0,
                file,
                drawer: [7, 17, 27][(file + 1) % 3],
                mask: 0,
                votes: [0, 0, 0],
              },
            })
            return
          }
          if (!existing || existing.board.winner) return
          const a = existing.board
          if (cmd.op === 'pin') {
            if (existing.pins.some(([u]) => u === id)) return
            existing.pins.push([id, index])
            a.votes[index]++
            return
          }
          if (cmd.op !== 'letter' || a.mask & flag || (index === 3 && a.mask !== 7)) return
          if (existing.participants.length === 1 && a.mask !== flag - 1) return
          const solution = [a.file, (a.file + 1) % 3, 1, 0]
          if (solution[index] !== cmd.choice) {
            a.mask &= index === 0 ? 0 : (1 << (index - 1)) - 1
            a.round++
            tell(p, '원본과 맞지 않아 이전 단서로 돌아갑니다.')
            return
          }
          a.mask |= flag
          if (a.mask === 15) {
            a.winner = b.name
            for (const participant of existing.participants) {
              const q = players.get(participant)
              if (!q?.online || q.body.zone !== 0 || !participants.includes(participant)) continue
              const r = this.update(q, now)
              if (r.stall === c.marketStart) continue
              if (r.mailbox) r.paper++
              r.mailbox = true
              r.stall = c.marketStart
              grant(r, 20)
            }
          }
        }
      }
    }
  }
}
