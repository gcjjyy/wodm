import { randomUUID } from 'node:crypto'
import type { Offer } from '../shared/protocol.js'
import type { Player } from './simActors.js'
import { distance } from './simMath.js'

export function tell(player: Player, message: string) {
  player.messages.push(message)
  if (player.messages.length > 12) player.messages.shift()
}

type Trade = {
  offer: Offer
  seller: Player
  buyer: Player
  expires: number
}

function eligible(a: Player, b: Player) {
  return (
    a !== b &&
    a.online &&
    b.online &&
    a.body.hp > 0 &&
    b.body.hp > 0 &&
    a.body.zone === b.body.zone &&
    distance(a.body, b.body) <= 6
  )
}

/** A single live proposal per player. Revalidate at commit; a proposal never owns assets. */
export class Trades {
  private indexed = new Map<string, Trade>()

  view(id: string) {
    const trade = this.indexed.get(id)
    return trade ? { ...trade.offer } : null
  }

  propose(a: Player, b: Player | undefined, amount: number, price: number, now: number) {
    if (!b || !eligible(a, b)) return tell(a, '같은 지역에서 6m 이내의 상대를 선택하세요.')
    if (this.indexed.has(a.body.id) || this.indexed.has(b.body.id))
      return tell(a, '이미 진행 중인 거래가 있습니다.')
    if (
      !Number.isSafeInteger(amount) ||
      !Number.isSafeInteger(price) ||
      amount < 1 ||
      price < 1 ||
      amount > a.body.ore ||
      price > 1_000_000
    )
      return tell(a, '광석 보유량과 판매가를 확인하세요.')
    const offer = { id: randomUUID(), seller: a.body.id, buyer: b.body.id, price, amount }
    const trade = { offer, seller: a, buyer: b, expires: now + 60_000 }
    this.indexed.set(offer.seller, trade)
    this.indexed.set(offer.buyer, trade)
    tell(a, b.body.name + ' 님에게 판매를 제안했습니다.')
    tell(b, a.body.name + ' 님이 광석 판매를 제안했습니다.')
  }

  cancel(id: string, message = '거래가 취소되었습니다.') {
    const trade = this.indexed.get(id)
    if (!trade) return
    for (const p of [trade.seller, trade.buyer]) {
      this.indexed.delete(p.body.id)
      tell(p, message)
    }
  }

  tick(now: number) {
    for (const trade of this.indexed.values()) {
      if (now >= trade.expires || !eligible(trade.seller, trade.buyer)) this.cancel(trade.offer.seller)
    }
  }

  accept(id: string, offerId: string, now: number) {
    const t = this.indexed.get(id)
    if (!t || t.offer.buyer !== id || t.offer.id !== offerId) return
    const {
      seller,
      buyer,
      offer: { amount, price },
    } = t
    if (
      now >= t.expires ||
      !eligible(seller, buyer) ||
      seller.body.ore < amount ||
      buyer.body.credits < price
    )
      return this.cancel(id, '거래 조건이나 잔고가 달라져 취소되었습니다.')
    seller.body.ore -= amount
    buyer.body.ore += amount
    seller.body.credits += price
    buyer.body.credits -= price
    this.cancel(id, '거래 완료 · 광석 ' + amount + '개 / ' + price + ' 크레딧')
    return seller.body.id
  }
}
