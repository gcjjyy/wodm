import { blankGear, canUse, catalogue, fits, type Piece } from '../shared/gear.js'
import {
  validVault,
  vaultLimit,
  officer,
  lendable,
  type VaultCmd,
  type VaultLine,
  type Parcel,
  type VaultLog,
  type VaultView,
} from '../shared/guildVault.js'
import type { GroupView } from '../shared/social.js'
import type { Social } from './social.js'
import type { Player } from './simActors.js'
import { tell } from './simTrade.js'

// Inventory numbers are local to the lender. A checked-out row keeps only its loan
// number and owner reference. The only live copy is on the borrower's character.
type Row = VaultLine & { stored?: Piece }
type Chest = { rows: Row[]; log: VaultLog[] }
type State = { serial: number; guilds: [string, Chest][]; mail: [string, Parcel[]][] }
type Players = Map<string, Player>
const role = (guild: GroupView, id: string) => guild.members.find((m) => m.id === id)?.role
const ready = (p: Player) => p.online && p.body.hp > 0 && p.body.zone === 0
function draft(p: Player) {
  const s = p.body.gear ?? blankGear()
  return { ...s, rev: s.rev + 1, items: s.items.slice(), stock: s.stock.slice() }
}
function findItem(row: Row, players: Players) {
  return (
    row.stored ??
    (row.holder ? players.get(row.holder)?.body.gear?.items.find((i) => i.loan === row.id) : undefined)
  )
}
const log = (chest: Chest, now: number, row: Row, text: string) => {
  chest.log.unshift({ at: now, text: '#' + row.id + ' · ' + text })
  if (chest.log.length > 50) chest.log.length = 50
}
export class GuildVault {
  private serial: number
  private guilds: Map<string, Chest>
  private mail: Map<string, Parcel[]>
  constructor(saved?: State | null) {
    this.serial = saved?.serial ?? 0
    this.guilds = new Map(saved?.guilds)
    this.mail = new Map(saved?.mail)
  }
  save(): State {
    return structuredClone({ serial: this.serial, guilds: [...this.guilds], mail: [...this.mail] })
  }
  view(id: string, players: Players, social: Social, now: number): VaultView {
    const guild = this.guilds.size && social.canSiege(id) ? social.view(id, players, now).guild : null
    const chest = guild && this.guilds.get(guild.id)
    const entries: VaultView['entries'] = []
    if (chest)
      for (const row of chest.rows) {
        const piece = findItem(row, players)
        if (piece) {
          const { stored, ...publicRow } = row
          entries.push({ ...publicRow, request: row.request && { ...row.request }, piece: { ...piece } })
        }
      }
    return { entries, mail: this.mail.get(id) ?? [], log: chest?.log.slice() ?? [] }
  }
  private sendMail(id: string, at: number, reason: string, content: Pick<Parcel, 'piece' | 'mat' | 'count'>) {
    this.mail.set(id, [{ id: ++this.serial, at, reason, ...content }, ...(this.mail.get(id) ?? [])])
  }
  private claim(p: Player, id: number) {
    const messages = this.mail.get(p.body.id)
    const parcel = messages?.find((m) => m.id === id)
    if (!messages || !parcel) return
    const s = draft(p)
    if (parcel.piece) {
      if (s.items.some((i) => i.id === parcel.piece!.id)) return
      s.items.push(parcel.piece)
    } else if (parcel.mat !== undefined && parcel.count) s.stock[parcel.mat] += parcel.count
    else return
    if (!fits(s)) return tell(p, '가방 한 칸을 비워 주세요. 우편함에 계속 보관합니다.')
    p.body.gear = s
    if (messages.length === 1) this.mail.delete(p.body.id)
    else
      this.mail.set(
        p.body.id,
        messages.filter((m) => m !== parcel),
      )
    tell(p, '반송 우편을 가방에 넣었습니다.')
  }
  private checkout(row: Row, p: Player, chest: Chest, now: number) {
    const source = row.stored
    if (!source || !ready(p) || !canUse(catalogue[source.spec], p.body) || !source.durability) return false
    const s = draft(p)
    if (s.items.filter((i) => i.loan).length >= 3 || s.items.some((i) => i.loan === row.id)) return false
    s.items.push({ ...source, id: s.rev, loan: row.id, locked: true })
    if (!fits(s)) return false
    p.body.gear = s
    row.holder = p.body.id
    row.expires = now + 24 * 3600000
    row.rev++
    delete row.stored
    delete row.request
    log(chest, now, row, p.body.name + ' 반출 · ' + catalogue[source.spec].name)
    tell(p, '길드 대여품을 받았습니다. 24시간 뒤 자동 반납됩니다.')
    return true
  }
  private release(row: Row, chest: Chest, players: Players, now: number, reason: string, mail: boolean) {
    const item = findItem(row, players)
    if (!item) return
    const piece = { ...item, id: row.inventory }
    delete piece.slot
    delete piece.loan
    delete piece.locked
    if (row.holder) {
      const holder = players.get(row.holder)!
      const s = draft(holder)
      s.items = s.items.filter((i) => i.loan !== row.id)
      // Recalling the legacy pack can shrink a full bag. Never erase excess items.
      while (!fits(s)) {
        const index = s.stock.findIndex((n) => n > 0)
        const why = '대여 등짐 반납 · 초과 물품'
        if (index >= 0) {
          const count = Math.min(99, s.stock[index])
          s.stock[index] -= count
          this.sendMail(row.holder, now, why, { mat: index, count })
        } else {
          const n = s.items.findIndex(
            (i) =>
              !i.loan && !i.stored && i.slot === undefined && !s.offers.some((o) => o.piece?.id === i.id),
          )
          if (n === -1) break
          this.sendMail(row.holder, now, why, { piece: s.items.splice(n, 1)[0] })
        }
      }
      holder.body.gear = s
      tell(holder, catalogue[piece.spec].name + ' · ' + reason)
    }
    log(chest, now, row, reason + ' · ' + catalogue[piece.spec].name)
    if (mail) {
      this.sendMail(row.lender, now, reason, { piece })
      const owner = players.get(row.lender)
      if (owner?.online) tell(owner, '길드 창고에서 반송 우편이 도착했습니다.')
      chest.rows = chest.rows.filter((r) => r !== row)
    } else {
      row.rev++
      row.stored = piece
      delete row.expires
      delete row.holder
    }
  }
  private reconcile(chest: Chest, group: GroupView | null, players: Players, now: number) {
    for (const row of chest.rows) {
      if (!group || !role(group, row.lender) || (row.holder && !role(group, row.holder))) {
        this.release(row, chest, players, now, '소속 변경 · 원소유자에게 반송', true)
        continue
      }
      if (row.holder && row.expires! <= now) this.release(row, chest, players, now, '대여 기간 종료', false)
      const req = row.request
      if (!req) continue
      if (req.until <= now || !role(group, req.by)) {
        delete row.request
        row.rev++
        log(chest, now, row, '대여 신청 종료')
      } else if (req.first && !officer(role(group, req.first))) {
        delete req.first
        row.rev++
        log(chest, now, row, '직책 변경 · 첫 승인 취소')
      }
    }
  }
  tick(players: Players, social: Social, now: number) {
    for (const [guildId, chest] of this.guilds) {
      if (!chest.rows.length) continue
      let group: GroupView | null = null
      for (const row of chest.rows) {
        const g = social.view(row.lender, players, now).guild
        if (g?.id === guildId) {
          group = g
          break
        }
      }
      this.reconcile(chest, group, players, now)
    }
  }
  act(p: Player, c: VaultCmd, players: Players, social: Social, now: number, owners?: Map<string, string>) {
    if (!ready(p) || !validVault(c)) return
    const b = p.body
    if (c.op === 'claim') {
      if (c.rev === 0) this.claim(p, c.id)
      return
    }
    const g = social.view(b.id, players, now).guild
    if (!g || !role(g, b.id)) return
    const chest: Chest = this.guilds.get(g.id) ?? { rows: [], log: [] }
    this.reconcile(chest, g, players, now)
    if (c.op === 'deposit') {
      const s = draft(p)
      if (s.rev !== c.rev + 1 || chest.rows.length >= vaultLimit) return
      const item = s.items.find((i) => i.id === c.id)
      if (!item || !lendable(s, item, now))
        return tell(p, '착용·잠금·판매를 해제한 정비 이상 장비만 맡길 수 있습니다.')
      const row = { id: ++this.serial, rev: 0, inventory: item.id, lender: b.id, stored: item }
      s.items = s.items.filter((i) => i !== item)
      p.body.gear = s
      chest.rows.unshift(row)
      this.guilds.set(g.id, chest)
      log(chest, now, row, b.name + ' 입고 · ' + catalogue[item.spec].name + ' (가방 #' + item.id + ')')
      return tell(p, '길드 창고에 맡겼습니다. 언제든 회수할 수 있습니다.')
    }
    const row = chest.rows.find((r) => r.id === c.id && r.rev === c.rev)
    if (!row) return
    if (c.op === 'recall') {
      if (row.lender === b.id) this.release(row, chest, players, now, b.name + ' 회수 · 우편 발송', true)
      return
    }
    if (c.op === 'return') {
      if (row.holder === b.id) this.release(row, chest, players, now, b.name + ' 반납', false)
      return
    }
    const item = row.stored
    if (!item) return
    const d = catalogue[item.spec]
    if (c.op === 'borrow') {
      if (row.request || row.lender === b.id || !canUse(d, b) || !item.durability) return
      if (
        !fits({ ...draft(p), items: [...(b.gear?.items ?? []), item] }) ||
        (b.gear?.items.filter((i) => i.loan).length ?? 0) >= 3
      )
        return tell(p, '가방에 한 칸이 필요합니다. 대여는 3점까지 가능합니다.')
      if (d.grade < 3) {
        this.checkout(row, p, chest, now)
        return
      }
      row.request = { by: b.id, until: now + 120000 }
      row.rev++
      log(chest, now, row, b.name + ' 대여 승인 요청')
      return tell(p, '길드장·부관 중 두 명이 2분 이내에 승인해야 합니다.')
    }
    const request = row.request
    if (!request) return
    const elevated = officer(role(g, b.id))
    if (c.op === 'deny' && (elevated || request.by === b.id || row.lender === b.id)) {
      delete row.request
      row.rev++
      return log(chest, now, row, b.name + ' 신청 취소')
    }
    if (!elevated || c.op !== 'approve') return
    if (!request.first) {
      request.first = b.id
      row.rev++
      log(chest, now, row, b.name + ' 1차 승인')
      return
    }
    if (
      request.first === b.id ||
      (owners &&
        (!owners.has(request.first) || !owners.has(b.id) || owners.get(request.first) === owners.get(b.id)))
    )
      return tell(p, '서로 다른 계정의 임원 두 명이 승인해야 합니다.')
    const receiver = players.get(request.by)
    if (!receiver || !this.checkout(row, receiver, chest, now))
      return tell(p, '신청자의 중앙홀 접속과 가방 공간을 확인하세요.')
    log(chest, now, row, b.name + ' 최종 승인')
  }
}
