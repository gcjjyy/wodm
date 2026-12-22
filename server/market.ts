import { randomUUID } from 'node:crypto'
import {
  gear,
  items,
  itemCount,
  itemKeys,
  listingLimit,
  recipes,
  saleFee,
  validMarket,
  type MarketCmd,
  type MarketView,
  type Item,
  type Listing,
  type Receipt,
} from '../shared/market.js'
import type { Self } from '../shared/protocol.js'
import type { Player } from './simActors.js'
import { tell } from './simTrade.js'

type Players = Map<string, Player>
type Snapshot = { listings: Listing[]; receipts: [string, Receipt[]][] }

const bag = (b: Self) => (b.goods ??= { stock: {}, equipped: {} })

function add(b: Self, item: Item, delta: number) {
  const count = itemCount(b, item) + delta
  if (item === 'ore' || item === 'potions') b[item] = count
  else bag(b).stock[item] = count
}

/** A listing owns the exact stack removed from the seller. Inventory,
 * escrow and receipts are included together in one world snapshot. */
export class Market {
  private listings = new Map<string, Listing>()
  private receipts = new Map<string, Receipt[]>()
  private checkAt = 0
  constructor(saved?: Snapshot | null) {
    if (!saved) return
    this.listings = new Map(saved.listings.map((l) => [l.id, l]))
    this.receipts = new Map(saved.receipts)
  }
  save(): Snapshot {
    return { listings: [...this.listings.values()], receipts: [...this.receipts] }
  }
  view(id: string, now: number): MarketView {
    return {
      listings: [...this.listings.values()].filter((l) => l.expires > now),
      history: this.receipts.get(id) ?? [],
    }
  }
  private receipt(p: Player, l: Listing, kind: Receipt['kind'], credits: number, time: number) {
    const old = this.receipts.get(p.body.id) ?? []
    this.receipts.set(p.body.id, [
      { kind, item: l.item, amount: l.amount, credits, time },
      ...old.slice(0, 11),
    ])
    if (p.online)
      tell(
        p,
        '[위탁] ' +
          items[l.item] +
          ' ' +
          l.amount +
          '개 ' +
          kind +
          (credits ? ' · ' + (credits > 0 ? '+' : '') + credits + ' 크레딧' : ' · 가방에 반환했습니다.'),
      )
  }
  private returnListing(l: Listing, seller: Player, now: number, kind: '취소' | '만료') {
    if (!this.listings.delete(l.id)) return
    add(seller.body, l.item, l.amount)
    this.receipt(seller, l, kind, 0, now)
  }
  tick(players: Players, now: number) {
    if (now < this.checkAt) return
    this.checkAt = now + 1000
    for (const l of this.listings.values()) {
      if (l.expires > now) {
        this.checkAt = Math.min(this.checkAt, l.expires)
        continue
      }
      const seller = players.get(l.seller)
      if (seller) this.returnListing(l, seller, now, '만료')
    }
  }
  act(id: string, cmd: MarketCmd, players: Players, now: number) {
    const p = players.get(id)
    if (!validMarket(cmd) || !p?.online || p.body.hp <= 0) return
    const b = p.body
    if (b.zone !== 0) return tell(p, '제작과 위탁 거래는 중앙홀에서만 이용할 수 있습니다.')
    if ((cmd.op === 'buy' || cmd.op === 'list') && (b.crime ?? 0) >= 50)
      return tell(p, '수배 중에는 위탁 거래가 제한됩니다.')
    switch (cmd.op) {
      case 'list': {
        this.tick(players, now)
        if (itemCount(b, cmd.item) < cmd.amount) return tell(p, '판매할 수량이 부족합니다.')
        const count = [...this.listings.values()].filter((l) => l.seller === id).length
        if (count >= listingLimit) return tell(p, '최대 6개까지 등록할 수 있습니다.')
        if (this.listings.size >= 96) return tell(p, '현재 전체 위탁 판매대가 가득 찼습니다.')
        const key = randomUUID()
        add(b, cmd.item, -cmd.amount)
        this.listings.set(key, {
          id: key,
          seller: id,
          name: b.name,
          item: cmd.item,
          amount: cmd.amount,
          price: cmd.price,
          expires: now + 48 * 3600_000,
        })
        return tell(p, items[cmd.item] + ' ' + cmd.amount + '개를 48시간 동안 위탁했습니다.')
      }
      case 'cancel':
      case 'buy': {
        const l = this.listings.get(cmd.id)
        if (!l) return tell(p, '이미 판매되었거나 취소된 물품입니다.')
        const seller = players.get(l.seller)
        if (!seller) return tell(p, '현재 정산할 수 없습니다.')
        if (l.expires <= now) return this.returnListing(l, seller, now, '만료')
        if (cmd.op === 'cancel') {
          if (l.seller === id) this.returnListing(l, p, now, '취소')
          return
        }
        if (l.seller === id) return tell(p, '자신이 올린 물품입니다.')
        if (l.price > b.credits) return tell(p, '보유 크레딧이 부족합니다.')
        const proceeds = l.price - saleFee(l.price)
        if (!this.listings.delete(l.id)) return
        b.credits -= l.price
        seller.body.credits += proceeds
        add(b, l.item, l.amount)
        this.receipt(p, l, '구매', -l.price, now)
        this.receipt(seller, l, '판매', proceeds, now)
        return l.price
      }
      case 'craft': {
        const recipe = recipes.find((r) => r.item === cmd.item)!
        const price = cmd.amount * recipe.cost
        const costs = itemKeys
          .map((item) => ({ item, amount: cmd.amount * (recipe.needs[item] ?? 0) }))
          .filter((v) => v.amount > 0)
        if (b.credits < price || costs.some((v) => itemCount(b, v.item) < v.amount))
          return tell(p, '제작에 필요한 재료나 크레딧이 부족합니다.')
        b.credits -= price
        for (const v of costs) add(b, v.item, -v.amount)
        const output = cmd.amount * recipe.yield
        add(b, recipe.item, output)
        return tell(p, '[제작] ' + items[recipe.item] + ' ' + output + '개 완성 · −' + price + ' 크레딧')
      }
      case 'equip': {
        const spec = gear[cmd.item]
        if (b.level < spec.level) return tell(p, '레벨 ' + spec.level + '부터 장착할 수 있습니다.')
        if (itemCount(b, cmd.item) < 1) return tell(p, '가방에 장비가 없습니다.')
        const previous = bag(b).equipped[spec.slot]
        if (previous === cmd.item) return
        if (previous) add(b, previous, 1)
        add(b, cmd.item, -1)
        bag(b).equipped[spec.slot] = cmd.item
        return tell(p, items[cmd.item] + ' 장착')
      }
      case 'unequip': {
        const current = b.goods?.equipped[cmd.slot]
        if (!current) return
        delete bag(b).equipped[cmd.slot]
        add(b, current, 1)
        return tell(p, items[current] + ' 장착 해제')
      }
    }
  }
}
