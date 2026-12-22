import { randomUUID } from 'node:crypto'
import {
  flags,
  worksCost,
  type War,
  type Hall,
  type CommunityView,
  type Mark,
  type Merit,
  type PublicWorks,
  type Treaty,
  type CommunityCmd,
} from '../shared/community.js'
import type { Role, GuildRef, GroupKind } from '../shared/social.js'
import { hasExhibit } from '../shared/expedition.js'
import { distance } from '../shared/physics.js'
import type { Player } from './simActors.js'
import { tell } from './simTrade.js'

type Group = GuildRef & { kind: GroupKind; members: Map<string, Role>; bank?: { balance: number } }
type Petition = {
  id: string
  kind: Treaty
  from: string
  to: string
  by: string
  expires: number
  rosters: string[][]
}
type Campaign = War & { rosters: string[][]; next: number }
type Players = Map<string, Player>
type State = {
  week: number
  halls: Hall[]
  featured?: GuildRef
  liked: string[]
  pledges: { account: string; guild: string; kind: Merit }[]
  requests: Petition[]
  wars: Campaign[]
  results: string[]
  allies: string[][]
  raids: string[][]
  turns: { id: string; next: number }[]
  works: PublicWorks
  fraction: number
  departures: { id: string; others: string[]; until: number }[]
  dissolutions: { id: string; at: number }[]
}
const day = 86400000,
  week = 7 * day,
  minute = 60000
const period = (now: number) => Math.floor((now - Date.UTC(1969, 11, 28, 20)) / week)
const officer = (g: Group | undefined, id: string) => ['leader', 'officer'].includes(g?.members.get(id) ?? '')
const ref = (g: GuildRef): GuildRef => ({ id: g.id, name: g.name })

export class Community {
  readonly data: State
  private owners = new Map<string, string>()
  private tours = new Map<string, { id: string; until: number }>()
  private marks = new Map<string, Mark>()
  private last = 0
  private standings: CommunityView['ranking'] = []
  constructor(
    private all: Map<string, Group>,
    private by: Record<GroupKind, Map<string, Group>>,
    saved?: State,
  ) {
    this.data = saved
      ? structuredClone(saved)
      : {
          week: -1,
          halls: [],
          liked: [],
          pledges: [],
          requests: [],
          wars: [],
          results: [],
          allies: [],
          raids: [],
          turns: [],
          works: { balance: 0, freeUntil: 0, litUntil: 0, log: [] },
          fraction: 0,
          departures: [],
          dissolutions: [],
        }
    this.rank()
  }
  owner(id: string, account: string) {
    this.owners.set(id, account)
  }
  account(id: string) {
    return this.owners.get(id) ?? id
  }
  private rollover(now: number) {
    const s = this.data,
      key = period(now)
    if (s.week === key) return
    const winner = s.halls.filter((h) => h.likes > 0).sort((a, b) => b.likes - a.likes)[0]
    s.featured = winner && s.week + 1 === key ? ref(winner) : undefined
    s.week = key
    s.pledges = []
    s.liked = []
    for (const hall of s.halls) hall.likes = 0
    this.standings = []
  }
  private rank() {
    const rows = new Map<string, number[]>()
    for (const e of this.data.pledges) {
      if (!rows.has(e.guild)) rows.set(e.guild, [0, 0, 0])
      rows.get(e.guild)![['delivery', 'signal', 'donation'].indexOf(e.kind)]++
    }
    const clubs = [...rows.entries()].filter(([id]) => this.all.has(id))
    this.standings = clubs
      .map(([id, totals]) => ({
        ...ref(this.all.get(id)!),
        totals,
        score: totals.reduce(
          (sum, n, i) => sum + (n ? clubs.filter(([, counts]) => counts[i] <= n).length : 0),
          0,
        ),
      }))
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.totals.reduce((n, x) => n + x, 0) - a.totals.reduce((n, x) => n + x, 0) ||
          a.name.localeCompare(b.name),
      )
  }
  priority() {
    return this.standings.map((g) => g.id)
  }
  contribute(id: string, kind: Merit, now: number) {
    this.rollover(now)
    const guild = this.by.guild.get(id)?.id,
      account = this.account(id)
    if (!guild || this.data.pledges.filter((e) => e.account === account && e.kind === kind).length >= 3)
      return
    this.data.pledges.push({ account, guild, kind })
    this.rank()
  }
  levy(price: number) {
    if (!Number.isSafeInteger(price) || price <= 0) return
    const s = this.data
    s.fraction += price
    s.works.balance += Math.floor(s.fraction / 100)
    s.fraction %= 100
  }
  private spend(action: 'light' | 'repair', now: number, name: string) {
    const w = this.data.works,
      field = action === 'light' ? 'litUntil' : 'freeUntil'
    if (w[field] > now || w.balance < worksCost[action]) return false
    w.balance -= worksCost[action]
    w[field] = now + (action === 'light' ? day : 30 * minute)
    w.log.unshift(
      name +
        ' · ' +
        (action === 'light' ? '다리 조명 24시간' : '무료 수리 30분') +
        ' · −' +
        worksCost[action],
    )
    w.log = w.log.slice(0, 6)
    return true
  }
  recent(a: string, b: string, now: number) {
    return (
      (['guild', 'party'] as const).some(
        (k) => this.by[k].has(a) && this.by[k].get(a) === this.by[k].get(b),
      ) ||
      this.data.departures.some(
        (e) =>
          e.until > now && ((e.id === a && e.others.includes(b)) || (e.id === b && e.others.includes(a))),
      )
    )
  }
  departure(id: string, g: Group, now: number) {
    if (g.members.size > 1)
      this.data.departures.push({ id, others: [...g.members.keys()], until: now + week })
  }
  private link(id: string, kind: 'party' | 'guild') {
    const g = this.by[kind].get(id)
    return g && (kind === 'guild' ? this.data.allies : this.data.raids).find((team) => team.includes(g.id))
  }
  sameRaid(a: string, b: string) {
    const g = this.by.party.get(b)
    return !!(g && this.link(a, 'party')?.includes(g.id))
  }
  nextLoot(first: string | undefined, eligible: Player[]) {
    const party = first && this.by.party.get(first)
    if (!party) return
    const t = this.data.turns.find((t) => t.id === party.id)
    if (!t) return
    const ids = [...party.members.keys()]
    for (let i = 0; i < ids.length; i++) {
      const k = (t.next + i) % ids.length
      if (eligible.some((p) => p.body.id === ids[k])) {
        t.next = (k + 1) % ids.length
        return ids[k]
      }
    }
  }
  warFoes(a: string, b: string, zone: number, now: number) {
    return (
      (zone === 3 || zone === 4) &&
      this.data.wars.some(
        (w) =>
          w.starts <= now &&
          now < w.ends &&
          w.rosters.some((ids, i) => ids.includes(a) && w.rosters[1 - i].includes(b)),
      )
    )
  }
  private battle(w: Campaign, players: Players, now: number) {
    const remains = w.ends > now
    if (now < w.starts) return true
    if (now <= w.ends) {
      const count = flags.map(() => [0, 0])
      w.rosters.forEach((ids, i) => {
        for (const id of ids) {
          const p = players.get(id)
          if (!p?.online || p.body.hp <= 0) continue
          flags.forEach((f, j) => {
            if (p.body.zone === f.zone && distance(p.body, f) <= 3) count[j][i]++
          })
        }
      })
      count.forEach(([a, b], i) => {
        if (!a && !b) {
          w.progress[i] = 0
          return
        }
        if (a === b) return
        const side = a > b ? 0 : 1,
          sign = side === 0 ? 1 : -1
        if (w.points[i] === side) {
          w.progress[i] = 0
          return
        }
        w.progress[i] = sign * (Math.max(0, sign * w.progress[i]) + 1)
        if (Math.abs(w.progress[i]) >= 5) {
          w.progress[i] = 0
          w.points[i] = side
          for (const id of w.rosters[side]) {
            const p = players.get(id),
              f = flags[i]
            if (
              p?.online &&
              p.body.zone === f.zone &&
              p.body.hp > 0 &&
              distance(p.body, f) <= 3 &&
              this.by.guild.get(id)?.id === w.teams[side].id
            )
              this.contribute(id, 'signal', now)
          }
        }
      })
      if (now >= w.next) {
        for (const owner of w.points) if (owner >= 0) w.scores[owner]++
        w.next = now + 10000
      }
    }
    if (!remains) {
      const [a, b] = w.scores,
        text =
          w.teams[0].name +
          ' ' +
          a +
          ' 대 ' +
          b +
          ' ' +
          w.teams[1].name +
          ' · ' +
          (a === b ? '무승부' : w.teams[a > b ? 0 : 1].name + ' 승리')
      this.data.results = [text, ...this.data.results.slice(0, 7)]
      for (const id of w.rosters.flat()) {
        const p = players.get(id)
        if (p?.online) tell(p, '[길드전] ' + text)
      }
    }
    return remains
  }
  tick(players: Players, now: number, lord?: GuildRef) {
    this.rollover(now)
    if (now < this.last + 1000) return
    this.last = now
    const s = this.data
    for (const [key, t] of this.tours) if (t.until <= now) this.tours.delete(key)
    for (const [key, m] of this.marks) if (m.until <= now) this.marks.delete(key)
    s.requests = s.requests.filter((r) => r.expires > now && this.all.has(r.from) && this.all.has(r.to))
    s.wars = s.wars.filter((w) => this.battle(w, players, now))
    s.departures = s.departures.filter((e) => e.until > now)
    for (const d of s.dissolutions) {
      const g = this.all.get(d.id)
      if (
        !g ||
        d.at > now ||
        g.bank?.balance ||
        [...g.members.keys()].some((id) => players.get(id)?.body.zone === 17)
      )
        continue
      for (const id of g.members.keys()) {
        this.departure(id, g, now)
        this.by.guild.delete(id)
        const p = players.get(id)
        if (p) tell(p, '[길드] ' + g.name + ' 해산 완료')
      }
      this.all.delete(d.id)
      this.rank()
    }
    s.dissolutions = s.dissolutions.filter((d) => this.all.has(d.id))
    s.halls = s.halls.filter((h) => this.all.has(h.id))
    s.allies = s.allies.filter((pair) => pair.every((id) => this.all.has(id)))
    s.raids = s.raids.map((r) => r.filter((id) => this.all.has(id))).filter((r) => r.length >= 2)
    s.turns = s.turns.filter((t) => this.all.has(t.id))
    // When neutral, use available funds at the daily 20:00 KST opening.
    if (!lord && Math.floor((now % day) / minute) === 11 * 60) {
      this.spend('repair', now, '중앙홀')
      this.spend('light', now, '중앙홀')
    }
  }
  private hall(g: GuildRef): Hall {
    return this.data.halls.find((h) => h.id === g.id) ?? { ...ref(g), likes: 0, exhibits: [] }
  }
  view(id: string, now: number): CommunityView {
    const s = this.data,
      g = this.by.guild.get(id),
      p = this.by.party.get(id)
    const halls = [...this.all.values()]
      .filter((g) => g.kind === 'guild')
      .map((g) => this.hall(g))
      .sort((a, b) => b.likes - a.likes)
    const trip = this.tours.get(id),
      hall = trip && trip.until > now ? halls.find((h) => h.id === trip.id) : undefined
    const war = s.wars.find(
      (w) => w.rosters.some((r) => r.includes(id)) || w.teams.some((t) => t.id === g?.id),
    )
    const raid = this.link(id, 'party'),
      ally = this.link(id, 'guild')?.find((k) => k !== g?.id)
    const mark = this.marks.get(p?.id ?? '')
    return {
      requests: s.requests
        .filter((r) => r.expires > now && (r.to === p?.id || r.to === g?.id))
        .map((r) => ({
          kind: r.kind,
          id: r.id,
          from: this.all.get(r.from)?.name ?? '해산',
          expires: r.expires,
        })),
      war: war && {
        id: war.id,
        teams: war.teams,
        points: war.points,
        progress: war.progress,
        starts: war.starts,
        ends: war.ends,
        scores: war.scores,
      },
      results: s.results,
      alliance: ally && this.all.has(ally) ? ref(this.all.get(ally)!) : undefined,
      raid: raid?.filter((id) => this.all.has(id)).map((id) => ref(this.all.get(id)!)),
      rotate: s.turns.some((t) => t.id === p?.id),
      mark: mark && mark.until > now ? mark : undefined,
      ranking: this.standings,
      halls,
      featured: s.featured,
      liked: s.liked.includes(this.account(id)),
      tour: hall && trip ? { ...hall, until: trip.until } : undefined,
      disbandAt: s.dissolutions.find((d) => d.id === g?.id)?.at,
    }
  }
  act(p: Player, c: CommunityCmd, players: Players, now: number, lord?: GuildRef) {
    this.rollover(now)
    const id = p.body.id,
      g = this.by.guild.get(id),
      party = this.by.party.get(id),
      s = this.data
    const notice = (text: string) => tell(p, '[모임] ' + text)
    const guildAdmin = g && officer(g, id),
      captain = party && officer(party, id)
    switch (c.action) {
      case 'war':
      case 'alliance':
      case 'raid': {
        const source = c.action === 'raid' ? party : g
        const target =
          c.action === 'raid'
            ? this.by.party.get(
                [...players.values()].find(
                  (q) => q.online && !q.body.field?.blocked?.includes(id) && q.body.name === c.name,
                )?.body.id ?? '',
              )
            : this.all.get(c.id)
        if (!source || !officer(source, id) || !target || target === source || target.kind !== source.kind)
          return notice('다른 모임을 지정하고 대표 권한을 확인하세요.')
        if (
          s.requests.some(
            (r) => r.kind === c.action && r.to === target.id && r.from === source.id && r.expires > now,
          )
        )
          return notice('이미 요청했습니다.')
        s.requests.push({
          id: randomUUID(),
          kind: c.action,
          from: source.id,
          to: target.id,
          expires: now + minute,
          by: id,
          rosters: [[...source.members.keys()], [...target.members.keys()]],
        })
        for (const uid of target.members.keys()) {
          const q = players.get(uid)
          if (q?.online) tell(q, '[모임] ' + source.name + '의 제안 · 모임 창에서 응답하세요.')
        }
        return notice('제안을 보냈습니다. 60초 동안 유효합니다.')
      }
      case 'yes':
      case 'no': {
        const r = s.requests.find((r) => r.id === c.id && r.expires > now)
        if (!r) return
        const a = this.all.get(r.from),
          b = this.all.get(r.to)
        if (!a || !b || !officer(b, id) || !officer(a, r.by)) return
        s.requests = s.requests.filter((x) => x !== r)
        if (c.action === 'no') return notice('제안을 거절했습니다.')
        if (r.kind === 'raid') {
          const old = s.raids.find((t) => t.includes(a.id))
          if (s.raids.some((t) => t.includes(b.id)) || (old && old.length >= 4))
            return notice('이미 원정대에 속하거나 정원이 찼습니다.')
          if (old) old.push(b.id)
          else s.raids.push([a.id, b.id])
        } else {
          const enemies = s.wars.some((w) => w.ends > now && w.teams.some((t) => [a.id, b.id].includes(t.id)))
          const allied = s.allies.some((pair) => pair.includes(a.id) && pair.includes(b.id))
          if (r.kind === 'war') {
            if (
              allied ||
              enemies ||
              s.wars.some((w) => w.rosters.flat().some((x) => r.rosters.flat().includes(x)))
            )
              return notice('동맹끼리 또는 다른 전쟁 중에는 선전포고할 수 없습니다.')
            s.wars.push({
              id: r.id,
              teams: [ref(a), ref(b)],
              starts: now + 15 * minute,
              ends: now + 75 * minute,
              next: now + 15 * minute + 10000,
              scores: [0, 0],
              points: [-1, -1, -1],
              progress: [0, 0, 0],
              rosters: r.rosters,
            })
          } else {
            if (enemies || s.allies.some((pair) => pair.includes(a.id) || pair.includes(b.id)))
              return notice('기존 동맹이나 전쟁을 먼저 마치세요.')
            s.allies.push([a.id, b.id])
          }
        }
        for (const uid of [...a.members.keys(), ...b.members.keys()]) {
          const q = players.get(uid)
          if (q?.online) tell(q, '[모임] ' + a.name + ' · ' + b.name + ' 제안 성립')
        }
        return
      }
      case 'detach':
        if (captain)
          s.raids = s.raids.map((t) => t.filter((k) => k !== party.id)).filter((t) => t.length >= 2)
        return
      case 'break':
        if (guildAdmin) s.allies = s.allies.filter((t) => !t.includes(g.id))
        return
      case 'rotate':
        if (!captain) return
        if (s.turns.some((t) => t.id === party.id)) s.turns = s.turns.filter((t) => t.id !== party.id)
        else s.turns.push({ id: party.id, next: 0 })
        return
      case 'mark':
        if (!captain) return
        for (const key of this.link(id, 'party') ?? [party.id])
          this.marks.set(key, {
            x: p.body.x,
            z: p.body.z,
            by: p.body.name,
            zone: p.body.zone,
            until: now + 30000,
          })
        return
      case 'command':
      case 'diplomacy': {
        if (p.lastChat > now) return
        const keys = this.link(id, c.action === 'command' ? 'party' : 'guild')
        if (!keys) return
        p.lastChat = now + 750
        for (const key of keys)
          for (const uid of this.all.get(key)?.members.keys() ?? []) {
            const q = players.get(uid)
            if (q?.online && !q.body.field?.blocked?.includes(id))
              tell(
                q,
                (c.action === 'command' ? '[원정대] ' : '[동맹] ') + p.body.name + ' › ' + c.text.trim(),
              )
          }
        return
      }
      case 'crest': {
        if (!guildAdmin) return
        const hall = this.hall(g)
        if (!s.halls.includes(hall)) s.halls.push(hall)
        hall.crest = c.index
        return
      }
      case 'display': {
        if (!guildAdmin || (!this.hall(g).exhibits.includes(c.index) && !hasExhibit(p.body, c.index)))
          return notice('본인이 전시한 유물의 복제본만 배치할 수 있습니다.')
        const hall = this.hall(g)
        if (!s.halls.includes(hall)) s.halls.push(hall)
        if (hall.exhibits.includes(c.index)) hall.exhibits = hall.exhibits.filter((i) => i !== c.index)
        else if (hall.exhibits.length < 3) hall.exhibits.push(c.index)
        else notice('먼저 복제본을 하나 회수하세요.')
        return
      }
      case 'tour': {
        const h = s.halls.find((h) => h.id === c.id)
        if (!h?.exhibits.length) return notice('아직 전시품이 없습니다.')
        this.tours.set(id, { id: c.id, until: now + 3 * minute })
        return
      }
      case 'like': {
        const tour = this.tours.get(id),
          h = s.halls.find((h) => h.id === c.id),
          account = this.account(id)
        if (
          !tour ||
          tour.id !== c.id ||
          tour.until <= now ||
          !h ||
          s.liked.includes(account) ||
          g?.id === c.id
        )
          return notice('다른 길드 회관을 관람한 뒤 계정당 매주 한 번 추천할 수 있습니다.')
        s.liked.push(account)
        h.likes++
        return notice('방명록에 추천을 남겼습니다.')
      }
      case 'light':
      case 'repair':
        if (!guildAdmin || g.id !== lord?.id) return notice('성주 길드의 임원만 집행할 수 있습니다.')
        if (!this.spend(c.action, now, g.name)) return notice('사업 진행 중이거나 공공 기금이 부족합니다.')
        return notice('공공 사업을 시작했습니다.')
      case 'disband':
      case 'cancelDisband':
        if (g?.members.get(id) !== 'leader') return
        if (c.action === 'cancelDisband') s.dissolutions = s.dissolutions.filter((d) => d.id !== g.id)
        else if (!s.dissolutions.some((d) => d.id === g.id))
          s.dissolutions.push({ id: g.id, at: now + 3 * day })
        return
    }
  }
}
