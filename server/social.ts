import { routeTo } from '../shared/path.js'
import { Community } from './community.js'
import { collideGate, type Merit } from '../shared/community.js'
import type { Point } from '../shared/physics.js'
import { randomUUID } from 'node:crypto'
import { FormalSiege, formalDuration, scheduledStart, type FormalState } from './formal.js'
import {
  capacity,
  guildCost,
  guildLevel,
  siegeXs,
  siegeRadius,
  siegeSeconds,
  captureSeconds,
  validSocial,
  type SocialView,
  type GroupKind,
  type Role,
  type GroupView,
  type SocialCmd,
  type Bank,
  type Invitation,
  type SiegeView,
  type LeagueRow,
  type Rally,
} from '../shared/social.js'
import type { Player } from './simActors.js'
import { tell } from './simTrade.js'

type Players = Map<string, Player>
type GuildFund = Bank & { day: number }
type Group = { id: string; kind: GroupKind; name: string; members: Map<string, Role>; bank?: GuildFund }
type Invite = Invitation & { forId: string; by: string; source: string }
type Snapshot = {
  groups: Array<Omit<Group, 'members'> & { members: [string, Role][] }>
  league?: { week: number; rows: LeagueRow[] }
  siege: SiegeView
  formal?: FormalState
  community?: Community['data']
}
const freshPoints = () => siegeXs.map(() => ({ owner: null, lead: null, progress: 0, contested: false }))
const emptySiege = (): SiegeView => ({ points: freshPoints(), teams: [], next: 0, end: 0, history: [] })
const today = (ms: number) => Math.floor((ms + 9 * 3600_000) / 86400_000)
const weekOf = (now: number) => Math.floor((now - Date.UTC(1969, 11, 28, 20)) / (7 * 86400000))
const elevated = (role?: Role) => role === 'leader' || role === 'officer'
const label = { guild: '길드', party: '파티' }

export class Social {
  private meetings = new WeakMap<Group, NonNullable<SocialView['meetup']>>()
  private all = new Map<string, Group>()
  grouped(id: string) {
    return this.by.guild.has(id) || this.by.party.has(id)
  }
  private by = { party: new Map<string, Group>(), guild: new Map<string, Group>() }
  private invitations = new Map<string, Invite>()
  private league = { week: -1, rows: [] as LeagueRow[] }
  private orders = new Map<string, Rally>()
  private siege = emptySiege()
  private formal?: FormalSiege
  private captureAt = 0
  private scoreAt = 0
  private cleanupAt = 0
  private community: Community

  constructor(saved?: Snapshot | null) {
    for (const raw of saved?.groups ?? []) {
      const g = { ...raw, members: new Map(raw.members) }
      this.all.set(g.id, g)
      for (const id of g.members.keys()) this.by[g.kind].set(id, g)
    }
    this.community = new Community(this.all, this.by, saved?.community)
    if (!saved) return
    if (saved.league) this.league = saved.league
    this.siege = saved.siege
    if (saved.formal) this.formal = new FormalSiege(saved.formal.start, saved.formal)
  }

  save(): Snapshot {
    return {
      groups: Array.from(this.all.values(), (g) => ({ ...g, members: [...g.members] as [string, Role][] })),
      league: structuredClone(this.league),
      siege: this.siege,
      community: structuredClone(this.community.data),
      formal: this.formal?.save(),
    }
  }
  owner(id: string, account: string) {
    this.community.owner(id, account)
  }
  groups(id: string) {
    return [...(this.by.party.get(id)?.members.keys() ?? [id])]
  }
  recent(a: string, b: string, now: number) {
    return this.community.recent(a, b, now)
  }
  nextLoot(first: string | undefined, eligible: Player[]) {
    return this.community.nextLoot(first, eligible)
  }
  sameRaid(a: string, b: string) {
    return this.community.sameRaid(a, b)
  }
  levy(price: number) {
    this.community.levy(price)
  }
  contribute(id: string, kind: Merit, now: number) {
    this.community.contribute(id, kind, now)
  }
  freeRepair(now: number) {
    return this.community.data.works.freeUntil > now
  }
  warFoes(a: string, b: string, zone: number, now: number) {
    return this.community.warFoes(a, b, zone, now)
  }
  gate(b: Point, from: Point) {
    collideGate(b, from, this.formal?.state)
  }
  guards() {
    return this.formal?.guards() ?? []
  }
  guard(id: string, target: string) {
    return this.formal?.guard(id, target)
  }
  sameParty(a: string, b: string) {
    return this.by.party.has(a) && this.by.party.get(a) === this.by.party.get(b)
  }
  canSiege(id: string) {
    return this.by.guild.has(id)
  }
  foes(a: string, b: string) {
    return this.canSiege(a) && this.canSiege(b) && this.by.guild.get(a) !== this.by.guild.get(b)
  }

  siegeFoes(a: string, b: string) {
    return this.formal ? this.formal.foes(a, b) : this.foes(a, b)
  }
  damage(id: string) {
    this.formal?.damage(id)
  }

  private groupView(g: Group | undefined, players: Players): GroupView | null {
    if (!g) return null
    const members = []
    for (const [id, role] of g.members) {
      const p = players.get(id)
      if (!p) continue
      const { name, zone, hp, maxHp, level } = p.body
      members.push({ id, role, name, zone, hp, maxHp, level, online: p.online })
    }
    return { id: g.id, name: g.name, members }
  }

  view(id: string, players: Players, now: number): SocialView {
    const party = this.by.party.get(id)
    const pin = party && this.meetings.get(party)
    const guild = this.by.guild.get(id)
    const invites = []
    for (const inv of this.invitations.values()) {
      if (inv.forId !== id || inv.expires <= now) continue
      const { group, name, sender, expires } = inv
      invites.push({ id: inv.id, group, name, sender, expires })
    }
    return {
      meetup: pin && pin.until > now ? pin : undefined,
      ladder: this.league.week === weekOf(now) ? this.league.rows.slice(0, 10) : [],
      rally:
        guild && players.get(id)?.body.zone === 17 && (this.orders.get(guild.id)?.until ?? 0) > now
          ? this.orders.get(guild.id)
          : undefined,
      party: this.groupView(this.by.party.get(id), players),
      guild: this.groupView(guild, players),
      bank: guild?.bank ?? null,
      invites,
      community: this.community.view(id, now),
      publicWorks: this.community.data.works,
      siege: this.formal?.view(id, this.siege) ?? this.siege,
    }
  }

  private announce(g: Group, players: Players, message: string) {
    for (const id of g.members.keys()) {
      const p = players.get(id)
      if (p?.online) tell(p, '[' + label[g.kind] + '] ' + message)
    }
  }

  private create(p: Player, kind: GroupKind, name: string, now: number) {
    if (this.by[kind].has(p.body.id)) return
    const id = randomUUID()
    const g: Group = { id, kind, name, members: new Map([[p.body.id, 'leader']]) }
    if (kind === 'guild') {
      if (p.body.level < guildLevel || p.body.credits < guildCost)
        return tell(p, '길드 창설에는 10레벨과 3,000 크레딧이 필요합니다.')
      for (const old of this.all.values()) {
        if (old.kind === 'guild' && old.name.toLowerCase() === name.toLowerCase())
          return tell(p, '이미 등록한 길드 이름입니다.')
      }
      p.body.credits -= guildCost
      g.bank = { balance: 0, day: today(now), withdrawn: 0, ledger: [], pending: null }
    }
    this.all.set(id, g)
    this.by[kind].set(p.body.id, g)
    this.clearInvites(p.body.id, kind)
    tell(p, name + ' 모임을 만들었습니다.')
    return g
  }

  private clearInvites(id: string, kind: GroupKind) {
    for (const [key, v] of this.invitations)
      if (v.group === kind && v.forId === id) this.invitations.delete(key)
  }

  private invite(p: Player, kind: GroupKind, name: string, players: Players, now: number) {
    const id = p.body.id
    const list = this.by[kind]
    const q = [...players.values()].find((q) => q.online && q.body.name.toLowerCase() === name.toLowerCase())
    if (!q || q === p) return tell(p, '접속 중인 다른 수장원의 이름을 입력하세요.')
    if (list.has(q.body.id)) return tell(p, '이미 ' + label[kind] + '에 속한 수장원입니다.')
    const g =
      list.get(id) ?? (kind === 'party' ? this.create(p, kind, p.body.name + ' 원정대', now) : undefined)
    if (!g || !elevated(g.members.get(id))) return tell(p, '초대 권한이 없습니다.')
    if (g.members.size >= capacity[kind]) return tell(p, '정원이 가득 찼습니다.')
    for (const v of this.invitations.values()) {
      if (v.forId === q.body.id && v.group === kind && v.source === g.id && v.expires > now)
        return tell(p, '이미 초대를 보냈습니다.')
    }
    const token = randomUUID()
    this.invitations.set(token, {
      id: token,
      group: kind,
      name: g.name,
      sender: p.body.name,
      forId: q.body.id,
      by: id,
      source: g.id,
      expires: now + 60000,
    })
    tell(p, q.body.name + ' 님에게 초대를 보냈습니다.')
    tell(q, p.body.name + ' 님의 ' + label[kind] + ' 초대 · 모임 창에서 60초 안에 응답하세요.')
  }

  private reply(p: Player, token: string, accept: boolean, players: Players, now: number) {
    const v = this.invitations.get(token)
    if (!v || v.forId !== p.body.id) return
    this.invitations.delete(token)
    const g = this.all.get(v.source)
    if (!accept) return tell(p, '초대를 거절했습니다.')
    if (
      !g ||
      now >= v.expires ||
      !elevated(g.members.get(v.by)) ||
      g.members.size >= capacity[g.kind] ||
      this.by[g.kind].has(p.body.id)
    )
      return tell(p, '초대가 만료되었거나 정원이 찼습니다.')
    g.members.set(p.body.id, g.kind === 'guild' ? 'recruit' : 'member')
    this.by[g.kind].set(p.body.id, g)
    this.clearInvites(p.body.id, g.kind)
    this.announce(g, players, p.body.name + ' 님이 합류했습니다.')
  }

  private leave(g: Group, p: Player, who: Player, players: Players, now: number) {
    const id = who.body.id
    if (g.kind === 'guild' && who.body.zone === 17) return tell(p, '성채를 떠난 뒤 소속을 바꿀 수 있습니다.')
    if (g.kind === 'guild' && g.members.size === 1)
      return tell(p, '마지막 길드원은 회관에서 72시간 해산 예고를 시작하세요.')
    if (g.members.size === 1 && g.bank?.balance)
      return tell(p, '해산하기 전에 길드 금고의 잔액을 정산하세요.')
    if (g.members.get(id) === 'leader' && g.members.size > 1) {
      const next =
        [...g.members].find(([, role]) => role === 'officer') ?? [...g.members].find(([m]) => m !== id)!
      g.members.set(next[0], 'leader')
    }
    if (g.bank?.pending?.by === id) g.bank.pending = null
    this.announce(g, players, who.body.name + ' 님이 떠났습니다.')
    this.community.departure(id, g, now)
    this.by[g.kind].delete(id)
    g.members.delete(id)
    if (!g.members.size) this.all.delete(g.id)
    for (const [key, v] of this.invitations)
      if (v.source === g.id && v.by === id) this.invitations.delete(key)
  }

  private fund(
    p: Player,
    cmd: Extract<SocialCmd, { op: 'deposit' | 'withdraw' }> | { op: 'approve' | 'reject'; id: string },
    players: Players,
    now: number,
  ) {
    const g = this.by.guild.get(p.body.id)
    if (!g?.bank) return
    const bank = g.bank
    if (bank.day !== today(now)) {
      bank.day = today(now)
      bank.withdrawn = 0
    }
    if (bank.pending && bank.pending.expires <= now) bank.pending = null
    const isOfficer = (id: string) => elevated(g.members.get(id))
    const transfer = (q: Player, amount: number, approvedBy?: string) => {
      q.body.credits -= amount
      bank.balance += amount
      if (amount < 0) bank.withdrawn -= amount
      bank.ledger.unshift({ time: now, name: q.body.name, amount, approvedBy })
      bank.ledger.length = Math.min(bank.ledger.length, 50)
      this.announce(
        g,
        players,
        q.body.name + ' · 금고 ' + (amount < 0 ? '출금 ' : '입금 ') + Math.abs(amount) + ' 크레딧',
      )
    }
    if (cmd.op === 'deposit') {
      if (cmd.amount > p.body.credits) return tell(p, '보유 크레딧이 부족합니다.')
      return transfer(p, cmd.amount)
    }
    if (!isOfficer(p.body.id)) return tell(p, '길드장과 부관만 출금할 수 있습니다.')
    if (cmd.op === 'withdraw') {
      if (bank.pending) return tell(p, '처리 중인 출금 요청이 있습니다.')
      if (cmd.amount > bank.balance) return tell(p, '길드 금고 잔액이 부족합니다.')
      if (bank.withdrawn + cmd.amount <= 5000) return transfer(p, -cmd.amount)
      bank.pending = {
        id: randomUUID(),
        by: p.body.id,
        name: p.body.name,
        amount: cmd.amount,
        expires: now + 60000,
      }
      return this.announce(
        g,
        players,
        p.body.name + ' 님이 출금 승인을 요청했습니다. 다른 임원의 확인이 필요합니다.',
      )
    }
    const request = bank.pending
    if (!request || !('id' in cmd) || request.id !== cmd.id) return
    if (cmd.op === 'reject') {
      bank.pending = null
      return this.announce(g, players, '출금 요청이 취소되었습니다.')
    }
    if (request.by === p.body.id) return tell(p, '다른 임원이 승인해야 합니다.')
    const receiver = players.get(request.by)
    bank.pending = null
    if (!receiver || !isOfficer(request.by) || request.amount > bank.balance)
      return tell(p, '출금 조건이 바뀌어 취소했습니다.')
    transfer(receiver, -request.amount, p.body.name)
  }

  act(id: string, cmd: SocialCmd, players: Players, now: number) {
    const p = players.get(id)
    if (!p?.online || !validSocial(cmd)) return
    switch (cmd.op) {
      case 'meetup': {
        const group = this.by.party.get(id)
        if (!group || !p.body.hp || p.body.zone !== cmd.zone || p.body.field?.practice !== undefined) return
        if ((this.meetings.get(group)?.until ?? 0) > now + 55000)
          return tell(p, '파티 합류 지점은 5초마다 변경할 수 있습니다.')
        if (!routeTo(cmd.zone, p.body, cmd).length) return tell(p, '걸어갈 수 있는 지점을 선택하세요.')
        this.meetings.set(group, { zone: cmd.zone, x: cmd.x, z: cmd.z, by: p.body.name, until: now + 60000 })
        return this.announce(
          group,
          players,
          p.body.name + ' 님이 지도(M)에 합류 지점을 찍었습니다. 60초 동안 표시됩니다.',
        )
      }
      case 'rally': {
        const guild = this.by.guild.get(id)
        if (!guild || !elevated(guild.members.get(id)) || p.body.zone !== 17 || !p.body.hp) return
        if (this.formal) {
          const f = this.formal.view(id, this.siege).formal!
          if (f.role !== 'active' || f.stage === 'ready' || (f.stage === 'towers' && cmd.point === 1)) return
        } else if (this.siege.end <= now) return
        const prior = this.orders.get(guild.id)
        if (prior && prior.until > now + 15000) return tell(p, '집결 신호는 5초마다 변경할 수 있습니다.')
        this.orders.set(guild.id, { point: cmd.point, by: p.body.name, until: now + 20000 })
        return
      }
      case 'community':
        if (p.body.hp <= 0) return
        if (cmd.action === 'forward') return this.formal?.forward(id)
        return this.community.act(
          p,
          cmd,
          players,
          now,
          this.siege.holder && this.siege.holder.at + 7 * 86400000 > now ? this.siege.holder : undefined,
        )
      case 'deposit':
      case 'withdraw':
        return this.fund(p, cmd, players, now)
      case 'approve':
      case 'reject':
        return this.fund(p, { op: cmd.op, id: cmd.id }, players, now)
      case 'create':
        this.create(p, cmd.group, cmd.group === 'guild' ? cmd.name : p.body.name + ' 원정대', now)
        return
      case 'invite':
        return this.invite(p, cmd.group, cmd.name, players, now)
      case 'accept':
      case 'decline':
        return this.reply(p, cmd.id, cmd.op === 'accept', players, now)
      case 'leave':
      case 'kick':
      case 'chat':
      case 'role': {
        const g = this.by[cmd.group].get(id)
        if (!g) return
        if (cmd.op === 'chat') {
          if (p.lastChat > now) return
          p.lastChat = now + 750
          return this.announce(g, players, p.body.name + ' › ' + cmd.text.trim())
        }
        if (cmd.op === 'leave') return this.leave(g, p, p, players, now)
        const target = players.get(cmd.id)
        if (g.members.get(id) !== 'leader' || !target || target === p || !g.members.has(cmd.id)) return
        if (cmd.op === 'kick') return this.leave(g, p, target, players, now)
        if (g.kind === 'party' && cmd.role !== 'leader') return
        if (cmd.role === 'leader') g.members.set(id, g.kind === 'guild' ? 'officer' : 'member')
        g.members.set(cmd.id, cmd.role)
        if (g.bank?.pending?.by === cmd.id && !elevated(cmd.role)) g.bank.pending = null
        this.announce(g, players, target.body.name + ' 님의 직책이 바뀌었습니다.')
      }
    }
  }

  private finish(players: Players, now: number) {
    const s = this.siege
    const ranked = [...s.teams].sort((a, b) => b.score - a.score)
    const [top, second] = ranked
    const date = new Date(now + 9 * 3600_000).toISOString().slice(5, 16).replace('T', ' ')
    const result = !second
      ? '훈련 완료 · ' + top.name
      : top.score === second.score
        ? '무승부 · ' + top.name + ' / ' + second.name
        : '승리 · ' + top.name
    // Only count scoring pulses where opposing guilds were actually at objectives.
    const qualified = s.teams
      .filter((t) => (t.rounds ?? 0) >= 3)
      .sort((a, b) => (b.contestedScore ?? 0) - (a.contestedScore ?? 0))
    let leagueResult = ''
    if (qualified.length >= 2 && weekOf(s.end) === this.league.week) {
      const best = qualified[0].contestedScore ?? 0
      const winners = qualified.filter((t) => (t.contestedScore ?? 0) === best)
      if (best > 0) {
        const rows = this.league.rows.map((r) => ({ ...r }))
        for (const t of qualified) {
          let row = rows.find((r) => r.id === t.id)
          if (!row) {
            row = { id: t.id, name: t.name, points: 0, games: 0, wins: 0, draws: 0, captures: 0 }
            rows.push(row)
          }
          row.games++
          row.captures += t.contestedScore ?? 0
          if (winners.includes(t)) {
            if (winners.length > 1) {
              row.points++
              row.draws++
            } else {
              row.points += 3
              row.wins++
            }
          }
        }
        this.league.rows = rows.sort(
          (a, b) =>
            b.points - a.points || b.wins - a.wins || b.captures - a.captures || a.name.localeCompare(b.name),
        )
        leagueResult = ' · 리그 ' + (winners.length > 1 ? '공동 1위 +1' : winners[0].name + ' +3')
      }
    }
    this.orders.clear()
    const summary = result + ' · ' + top.score + '점' + (leagueResult || ' · 리그 미집계')
    const history = [date + '　' + summary, ...s.history].slice(0, 8)
    for (const p of players.values()) if (p.online) tell(p, '[부트 성채] ' + summary)
    this.siege = { ...emptySiege(), next: now + 30000, history, holder: s.holder, honors: s.honors }
  }

  tick(players: Players, now: number) {
    this.community.tick(players, now, this.siege.holder)
    if (this.league.week !== weekOf(now)) {
      this.league = { week: weekOf(now), rows: [] }
      for (const t of this.siege.teams) {
        t.rounds = 0
        t.contestedScore = 0
      }
    }
    if (now >= this.cleanupAt) {
      this.cleanupAt = now + 1000
      for (const [key, order] of this.orders) if (order.until <= now) this.orders.delete(key)
      for (const [key, v] of this.invitations) if (now >= v.expires) this.invitations.delete(key)
      for (const g of this.all.values()) {
        if (g.bank?.pending && now >= g.bank.pending.expires) g.bank.pending = null
        if (g.bank && g.bank.day !== today(now)) {
          g.bank.day = today(now)
          g.bank.withdrawn = 0
        }
      }
    }
    if (this.formal && now >= this.formal.state.start + formalDuration) {
      const end = this.formal.state.start + formalDuration
      const result = this.formal.result()
      this.orders.clear()
      this.formal = undefined
      const date = new Date(end + 9 * 3600_000).toISOString().slice(5, 16).replace('T', ' ')
      const history = [...this.siege.history]
      const honors = [...(this.siege.honors ?? [])]
      if (result) {
        history.unshift(date + '　' + result.summary)
        if (result.holder) honors.unshift(history[0])
        for (const p of players.values()) if (p.online) tell(p, '[부트 성채] ' + result.summary)
      }
      this.siege = {
        ...emptySiege(),
        next: end + 30000,
        history: history.slice(0, 8),
        holder: result?.holder,
        honors: honors.slice(0, 8),
      }
    }
    if (this.siege.holder && now >= this.siege.holder.at + 7 * 86400_000) delete this.siege.holder
    const start = scheduledStart(now)
    if (start !== undefined) {
      if (!this.formal) {
        const { history, holder, honors } = this.siege
        this.siege = { ...emptySiege(), history, holder, honors }
        this.captureAt = this.scoreAt = 0
        this.orders.clear()
        this.formal = new FormalSiege(start)
      }
      this.formal.tick(players, this.by.guild, now, this.siege.holder, this.community.priority())
      return
    }
    if (now < this.captureAt) return
    const s = this.siege
    if (s.next > now) return
    const active = new Set<string>()
    const counts = siegeXs.map(() => new Map<string, number>())
    for (const p of players.values()) {
      if (!p.online || p.body.zone !== 17 || p.body.hp <= 0) continue
      const g = this.by.guild.get(p.body.id)
      if (!g) continue
      if (!s.teams.some((team) => team.id === g.id)) s.teams.push({ id: g.id, name: g.name, score: 0 })
      active.add(g.id)
      for (const [i, x] of siegeXs.entries()) {
        if (Math.hypot(x - p.body.x, p.body.z) <= siegeRadius)
          counts[i].set(g.id, (counts[i].get(g.id) ?? 0) + 1)
      }
    }
    if (!s.end) {
      if (!active.size) {
        this.captureAt = now + 250
        return
      }
      s.end = now + siegeSeconds * 1000
      this.captureAt = now + 1000
      this.scoreAt = now + 10000
      return
    }
    // Process at most one observed second. No one can earn capture or score
    // from time skipped during a restart or a suspended process.
    if (now > s.end + 1000) return this.finish(players, now)
    this.captureAt = (this.captureAt && now - this.captureAt < 1000 ? this.captureAt : now) + 1000
    for (const [i, count] of counts.entries()) {
      const p = s.points[i]
      const [a, b] = [...count].sort((a, b) => b[1] - a[1])
      p.contested = !!(a && b && a[1] === b[1])
      if (p.contested) continue
      if (!a || p.owner === a[0]) {
        p.lead = null
        p.progress = 0
        continue
      }
      if (p.lead !== a[0]) {
        p.lead = a[0]
        p.progress = 0
      }
      if (++p.progress >= captureSeconds) {
        p.owner = a[0]
        if (active.size >= 2)
          for (const q of players.values())
            if (
              q.online &&
              q.body.hp > 0 &&
              q.body.zone === 17 &&
              this.by.guild.get(q.body.id)?.id === a[0] &&
              Math.hypot(siegeXs[i] - q.body.x, q.body.z) <= siegeRadius
            )
              this.contribute(q.body.id, 'signal', now)
        p.lead = null
        p.progress = 0
      }
    }
    if (!this.scoreAt) {
      const since = now - (s.end - siegeSeconds * 1000)
      this.scoreAt = now + 10000 - (since % 10000)
    }
    if (now >= this.scoreAt) {
      this.scoreAt = (now - this.scoreAt < 1000 ? this.scoreAt : now) + 10000
      const participants = new Set(counts.flatMap((c) => Array.from(c.keys())))
      for (const t of s.teams) {
        if (!active.has(t.id)) continue
        const points = s.points.filter((p) => p.owner === t.id).length
        t.score += points
        if (participants.size >= 2 && participants.has(t.id)) {
          t.rounds = (t.rounds ?? 0) + 1
          t.contestedScore = (t.contestedScore ?? 0) + points
        }
      }
    }
    if (now >= s.end) this.finish(players, now)
  }
}
