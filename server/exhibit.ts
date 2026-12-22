import { routes, validVote, voteLimit, type ExhibitCmd, type ExhibitView } from '../shared/exhibit.js'
import type { Player } from './simActors.js'
import { tell } from './simTrade.js'

const week = 7 * 86400000
// Week zero closes on the first Monday of 1970, at Sunday 20:00 UTC.
const anchor = Date.UTC(1969, 11, 28, 20)
const period = (now: number) => Math.floor((now - anchor) / week)
interface Snapshot {
  week: number | null
  active: number
  opened: number[]
  votes: number[]
  accounts: [string, number][]
  donors: [string, number][]
}

export class Ballot {
  private current: number | null = null
  private active = 0
  private opened = [0, -2, -1]
  private votes = [0, 0, 0]
  private accounts = new Map<string, number>()
  private donors = new Map<string, number>()
  private honors: ExhibitView['honors'] = []
  constructor(saved?: Snapshot | null) {
    if (!saved) return
    this.current = saved.week
    this.active = saved.active
    this.opened = [...saved.opened]
    this.votes = [...saved.votes]
    this.accounts = new Map(saved.accounts)
    this.donors = new Map(saved.donors)
    this.rank()
  }

  save(): Snapshot {
    return {
      week: this.current,
      active: this.active,
      opened: [...this.opened],
      votes: [...this.votes],
      accounts: [...this.accounts],
      donors: [...this.donors],
    }
  }

  tick(now: number) {
    const target = period(now)
    if (this.current === null) {
      this.current = target
      this.opened = [target, target - 2, target - 1]
    }
    while (this.current < target) {
      const highest = Math.max(...this.votes)
      if (highest === 0) this.active = (this.active + 1) % routes.length
      else {
        const tied = this.votes.map((_, i) => i).filter((i) => this.votes[i] === highest)
        this.active = tied.reduce((a, b) => (this.opened[a] <= this.opened[b] ? a : b))
      }
      this.opened[this.active] = ++this.current
      this.votes.fill(0)
      this.accounts.clear()
      this.donors.clear()
      this.honors = []
    }
  }

  private rank() {
    this.honors = [...this.donors]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)
  }

  view(account: string, now: number): ExhibitView {
    this.tick(now)
    const donations = this.accounts.get(account) ?? 0
    const n = this.current!
    return {
      active: this.active,
      endsAt: anchor + (n + 1) * week,
      votes: [...this.votes],
      donations,
      rev: n * week + donations,
      honors: this.honors,
    }
  }

  act(account: string, p: Player, cmd: ExhibitCmd, now: number) {
    if (!account || !p.online || p.body.hp <= 0 || !validVote(cmd)) return
    const { rev, donations } = this.view(account, now)
    if (cmd.rev !== rev) return tell(p, '기증 내역이 바뀌었습니다. 이번 주 현황을 다시 확인하세요.')
    const b = p.body
    if (!b.exhibit || b.zone !== 0) return tell(p, '부팅등을 전시한 뒤 중앙홀에서 기증하세요.')
    if (b.ore < 1) return tell(p, '기증할 광석이 없습니다.')
    b.ore--
    this.accounts.set(account, donations + 1)
    this.donors.set(b.name, (this.donors.get(b.name) ?? 0) + 1)
    this.rank()
    if (donations < voteLimit) {
      this.votes[cmd.index]++
      tell(p, routes[cmd.index].name + '에 한 표를 보탰습니다. 광석 −1')
    } else tell(p, '기증 명판에 이름을 남겼습니다. 광석 −1 · 추가 투표 없음')
  }

  bonus(zone: number) {
    return routes[this.active].zones.includes(zone) ? 0.1 : 0
  }
}
