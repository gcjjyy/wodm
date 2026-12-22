import { driveTitle } from '../shared/drive.js'
import { allArchives, archiveTitle } from '../shared/gear.js'
import { titles } from '../shared/journey.js'
import {
  type DeskView,
  type FieldCmd,
  channels,
  reasons,
  growth,
  statPoints,
  respecPrice,
} from '../shared/field.js'
import { areas, countExhibits, bit } from '../shared/expedition.js'
import { distance } from '../shared/physics.js'
import type { Player } from './simActors.js'
import type { Social } from './social.js'
import { tell } from './simTrade.js'
import { trialAct } from './trial.js'
import type { TrialCmd } from '../shared/trial.js'
type Players = Map<string, Player>
type Event = { number: number; at: number; by: string; to?: string; message: string }
type Ticket = { id: number; at: number; by: string; target: string; reason: string; evidence: Event[] }
type Board = { reports: Ticket[]; serial: number }
export type Ops = { news: string; boost: number; until: number; muted: Record<string, number> }
export const blocked = (p: Player, id: string) => !!p.body.field?.blocked?.includes(id)
export class Desk {
  private posts: DeskView['posts'] = []
  private duels = new Map<string, NonNullable<DeskView['duel']>>()
  private team = new Map<string, string[]>()
  private events: Event[] = []
  private board: Board
  ops: Ops = { news: '', boost: 0, until: 0, muted: {} }
  constructor(state?: Board) {
    this.board = state ?? { reports: [], serial: 0 }
  }
  save() {
    return structuredClone(this.board)
  }
  record(at: number, by: string, message: string, to?: string) {
    this.events.push({ number: ++this.board.serial, at, by, message, to })
    if (this.events.length > 1200) this.events.splice(0, 100)
  }
  muted(p: Player) {
    return this.ops.muted[p.body.name] || 0
  }
  view(p: Player, now: number, bosses: number[]): DeskView {
    const id = p.body.id
    const duel = this.duels.get(id)
    return {
      posts: this.posts.filter((r) => r.until > now && !blocked(p, r.id)),
      duel: duel && duel.until > now ? { ...duel } : null,
      trial: this.team.get(id) ?? [],
      news: this.ops.until > now ? this.ops.news : '',
      boost: this.ops.until > now ? this.ops.boost : 0,
      muted: this.muted(p),
      bosses,
    }
  }
  leave(p: Player) {
    this.finish(p)
    this.unlink(p.body.id)
    this.posts = this.posts.filter((post) => post.id !== p.body.id)
  }
  finish(p: Player) {
    const d = this.duels.get(p.body.id)
    if (!d) return
    this.duels.delete(p.body.id)
    if (d.active) this.duels.delete(d.id)
  }
  opponent(p: Player, now: number) {
    const d = this.duels.get(p.body.id)
    return d?.active && d.until > now ? d.id : undefined
  }
  unlink(id: string) {
    const ids = this.team.get(id)
    if (!ids) return
    for (const member of ids) this.team.delete(member)
  }
  trial(p: Player, c: TrialCmd, players: Players, now: number) {
    const ids = this.team.get(p.body.id),
      prior = p.body.trial
    trialAct(p, c, now)
    const next = p.body.trial
    if (!ids || next === prior || !next) return
    // Only the puzzle is shared. Each witness decides their own verdict.
    for (const id of ids) {
      const q = players.get(id)
      if (!q || q === p || q.body.trial?.seed !== prior?.seed) continue
      const own = q.body.trial!
      q.body.trial = {
        ...own,
        stage: next.stage,
        misses: next.misses,
        wrong: next.wrong,
        until: next.until,
        rev: own.rev + 1,
      }
    }
    if (next.stage === 'verdict') this.unlink(p.body.id)
  }
  act(p: Player, c: FieldCmd, players: Players, now: number, social: Social) {
    const b = p.body,
      id = b.id,
      f = (b.field ??= {})
    const q = 'id' in c ? players.get(c.id) : undefined
    if (c.op === 'block') {
      if (!q || p === q) return
      const set = new Set(f.blocked)
      if (set.has(c.id)) {
        set.delete(c.id)
        tell(p, '차단 해제 · ' + q.body.name)
      } else {
        set.add(c.id)
        tell(p, '차단 · ' + q.body.name)
      }
      f.blocked = [...set].slice(-100)
      return
    }
    if (c.op === 'report') {
      if (
        !q ||
        p === q ||
        this.board.reports.some((r) => r.by === id && r.target === c.id && r.at > now - 60000)
      )
        return
      const evidence = this.events
        .filter(
          (e) =>
            e.at >= now - 60000 && (e.by === c.id || e.by === id) && (!e.to || e.to === id || e.to === c.id),
        )
        .slice(-20)
      const ticket = {
        id: ++this.board.serial,
        by: id,
        target: c.id,
        at: now,
        reason: reasons[c.index],
        evidence,
      }
      this.board.reports.push(ticket)
      if (this.board.reports.length > 300) this.board.reports.shift()
      return tell(p, '신고 #' + ticket.id + ' 접수 · 최근 60초의 관련 기록을 첨부했습니다.')
    }
    if (c.op === 'unlist') {
      this.posts = this.posts.filter((r) => r.id !== id)
      return
    }
    if (c.op === 'post' || c.op === 'whisper' || c.op === 'say') {
      if (this.muted(p) > now || p.lastChat > now) return
      if (c.op === 'whisper' && (!q?.online || q === p || blocked(q, id) || blocked(p, c.id)))
        return tell(p, '귓속말을 보낼 수 없습니다.')
      p.lastChat = now + 750
      if (c.op === 'post') {
        this.posts = this.posts.filter((r) => r.id !== id && r.until > now).slice(-49)
        this.posts.unshift({ id, name: b.name, zone: c.index, text: c.text.trim(), until: now + 900000 })
        this.record(now, id, c.text)
        return
      }
      const line =
        (c.op === 'whisper'
          ? '[귓속말] ' + b.name + ' → ' + q!.body.name
          : '[' + channels[c.index] + '] ' + b.name) +
        ' › ' +
        c.text.trim()
      this.record(now, id, line, c.op === 'whisper' ? c.id : undefined)
      for (const r of players.values()) {
        if (!r.online || blocked(r, id)) continue
        if (c.op === 'whisper' ? r !== p && r !== q : c.index === 0 && b.zone !== r.body.zone) continue
        tell(r, line)
      }
      return
    }
    if (
      c.op === 'follow' &&
      q?.online &&
      !blocked(q, id) &&
      this.posts.some((r) => r.id === q.body.id && r.until > now)
    ) {
      if (p.lastChat > now || this.muted(p) > now) return
      p.lastChat = now + 5000
      tell(q, '[모집] ' + b.name + ' 님이 참가를 희망합니다. 파티에서 초대하세요.')
      return tell(p, '참가 요청을 보냈습니다.')
    }
    if (c.op === 'stats' && b.zone === 0) {
      const count = c.stats.reduce((s, n) => s + n, 0)
      const cost = respecPrice(b, c.stats)
      if (count > statPoints(b.level) || b.credits < cost) return tell(p, '조정점이나 크레딧이 부족합니다.')
      f.baseHp ??= b.maxHp
      f.baseMp ??= b.maxMp
      f.stats = c.stats.slice()
      const { hp, mp } = growth(b)
      b.maxHp = hp
      b.maxMp = mp
      b.hp = Math.min(hp, b.hp)
      b.mp = Math.min(mp, b.mp)
      b.credits -= cost
      return tell(p, '훈련실 · 조정점 ' + count + '점 적용')
    }
    if (c.op === 'badge') {
      if (!c.index) delete b.badge
      else if (c.index === 12) {
        if (b.drive?.clears) b.badge = driveTitle
      } else if (c.index === 11) {
        if (allArchives(b.gear)) b.badge = archiveTitle
      } else if (c.index === 10) {
        if (f.rank === 5) b.badge = titles[b.job]
      } else if (c.index === 9) {
        if ((f.seals ?? 0) >= 10) b.badge = '야간 선배'
      } else if (bit(b.quests?.bosses, c.index - 1)) b.badge = areas[c.index - 1].title
      return
    }
    if (c.op === 'dye' && b.zone === 0) {
      b.dye = c.index
      return
    }
    if (c.op === 'terminal' && b.zone > 0 && b.zone <= 16 && p.pvpUntil <= now) {
      f.terminal = b.zone
      return tell(p, '현재 지역 입구를 부활 단말로 등록했습니다.')
    }
    if (c.op === 'mentor' && b.level >= 10 && !b.zone) {
      f.mentor = !f.mentor
      return
    }
    if ((c.op === 'kit' || c.op === 'disk') && b.zone === 0) {
      const cost = c.op === 'kit' ? 45 : 60
      const key = c.op === 'kit' ? 'kits' : 'disks'
      if (b.credits < cost || (f[key] ?? 1) >= 99) return
      b.credits -= cost
      f[key] = (f[key] ?? 1) + 1
      return
    }
    if (c.op === 'leaveTrial') return this.unlink(id)
    if (c.op === 'groupTrial' && b.zone === 0) {
      const ids = social.groups(id)
      if (
        ids.length < 2 ||
        !ids.every((i) => {
          const a = players.get(i)
          return (
            a?.online &&
            a.body.hp > 0 &&
            !a.body.zone &&
            a.body.field?.practice === undefined &&
            countExhibits(a.body) === 8 &&
            (!a.body.trial || a.body.trial.stage === 'closed') &&
            !this.opponent(a, now)
          )
        })
      )
        return tell(p, '파티원 모두 전시 8점을 마친 뒤 중앙홀에 모여주세요. 진행 중인 재판은 먼저 끝내세요.')
      for (const i of ids) {
        const a = players.get(i)!
        trialAct(a, { type: 'trial', op: 'start', rev: a.body.trial?.rev ?? 0 }, now)
        a.body.trial!.seed = b.trial?.seed ?? a.body.trial!.seed
        this.team.set(i, ids)
        tell(a, '파티 재판 개정 · 같은 증거를 함께 조사하세요.')
      }
      for (const i of ids) players.get(i)!.body.trial!.seed = b.trial!.seed
      return
    }
    if (
      (c.op === 'duel' || c.op === 'acceptDuel') &&
      q?.online &&
      p !== q &&
      !b.zone &&
      !q.body.zone &&
      q.body.hp > 0 &&
      !blocked(q, id) &&
      q.body.field?.practice === undefined &&
      !this.opponent(q, now) &&
      !this.opponent(p, now)
    ) {
      if (c.op === 'duel') {
        if (p.lastChat > now) return
        p.lastChat = now + 3000
        this.duels.set(c.id, { id, name: b.name, until: now + 30000, active: false })
        return tell(p, '결투 제안 · 30초간 응답 대기')
      }
      const offer = this.duels.get(id)
      if (offer?.id !== c.id || offer.until <= now) return
      this.duels.set(c.id, { id, name: b.name, until: now + 90000, active: true })
      this.duels.set(id, { id: c.id, name: q.body.name, until: now + 90000, active: true })
      for (const participant of [q, p])
        tell(participant, '모의 결투 시작 · 먼저 쓰러지면 종료, 사망 손실 없음')
    }
  }
}
