import { useState } from 'react'
import {
  Anvil,
  Backpack,
  Boxes,
  CircuitBoard,
  Coins,
  FlaskRound,
  Gem,
  Hammer,
  Shield,
  ShoppingBag,
  Store,
  Swords,
  Ticket,
  Wrench,
} from 'lucide-react'
import {
  equipment,
  gear,
  isGear,
  itemCount,
  itemKeys,
  items,
  listingLimit,
  maxPrice,
  maxQuantity,
  recipes,
  saleFee,
  slotNames,
  slots,
  type Item,
} from '../shared/market'
import type { Cmd, View } from '../shared/protocol'
import { useFresh } from './Window'
import './market.css'

type Props = { trading?: boolean; view: View; send: (cmd: Cmd) => void; close: () => void }
const tabs = { craft: '제작', gear: '장착', buy: '사기', sell: '팔기', log: '거래 기록' }
const icons = { craft: Hammer, gear: Backpack, buy: ShoppingBag, sell: Store, log: Ticket }
const fmt = (n: number) => n.toLocaleString('ko-KR')
export const description = (item: Item) => {
  if (isGear(item)) {
    const { level, power, armor } = gear[item]
    return ['Lv.' + level, power ? '위력 +' + power : '', armor ? '방어 +' + armor : '']
      .filter(Boolean)
      .join(' · ')
  }
  return {
    fuse: '조립 키트와 장비의 재료',
    kit: '금선 회로의 재료',
    circuit: '상급 장비의 재료',
    ore: '사냥으로 얻는 공통 재료',
    potions: '생명력 18% 회복',
  }[item]
}
const left = (ms: number) => {
  const minutes = Math.ceil(ms / 60_000)
  return minutes >= 60
    ? Math.floor(minutes / 60) + '시간 ' + (minutes % 60) + '분'
    : Math.max(0, minutes) + '분'
}
function Mark({ item }: { item: Item }) {
  const Icon = isGear(item)
    ? { weapon: Swords, armor: Shield, accessory: Gem }[gear[item].slot]
    : { fuse: Anvil, kit: Wrench, circuit: CircuitBoard, potions: FlaskRound, ore: Boxes }[item]
  return (
    <span className={'marketMark ' + (isGear(item) ? 'crafted' : '')}>
      <Icon size={19} />
    </span>
  )
}
function Workbench({ view: { me }, send }: Props) {
  const [amount, bulk] = useState(1)
  return (
    <>
      <div className="mktRow">
        <b>한 번에 만들 개수</b>
        <div className="mktTypes">
          {[1, 5, 10].map((n) => (
            <button key={n} aria-pressed={amount === n} onClick={() => bulk(n)}>
              ×{n}
            </button>
          ))}
        </div>
      </div>
      <div className="mktList">
        {recipes.map((r) => {
          const needs = itemKeys.filter((key) => r.needs[key])
          const can =
            me.credits >= r.cost * amount && needs.every((k) => itemCount(me, k) >= r.needs[k]! * amount)
          return (
            <div className="mktProduct" key={r.item}>
              <Mark item={r.item} />
              <div>
                <b>
                  {items[r.item]} ×{r.yield * amount}
                </b>
                <small>{description(r.item)}</small>
                <div className="mktStock">
                  {needs.map((k) => {
                    const has = itemCount(me, k),
                      required = r.needs[k]! * amount
                    return (
                      <span key={k} className={has >= required ? 'ok' : 'low'}>
                        {items[k]} {fmt(has)}/{required}
                      </span>
                    )
                  })}
                </div>
              </div>
              <button
                aria-label={items[r.item] + ' 제작'}
                disabled={!can}
                onClick={() => send({ type: 'market', op: 'craft', item: r.item, amount })}
              >
                제작{' '}
                <small>
                  <Coins />
                  {fmt(amount * r.cost)}
                </small>
              </button>
            </div>
          )
        })}
      </div>
    </>
  )
}

function Outfit({ view: { me }, send }: Props) {
  const { armor, power } = equipment(me)
  return (
    <>
      <div className="mktRow">
        장착 효과{' '}
        <b>
          위력 +{power} · 방어 +{armor}
        </b>
      </div>
      <div className="cols three">
        {slots.map((slot) => {
          const current = me.goods?.equipped[slot]
          const choices = itemKeys.filter(
            (k) => isGear(k) && gear[k].slot === slot && itemCount(me, k) > 0 && k !== current,
          )
          return (
            <section key={slot}>
              <h3>{slotNames[slot]}</h3>
              {current ? (
                <div className="mktProduct">
                  <Mark item={current} />
                  <div>
                    <b>{items[current]}</b>
                    <small>{description(current)}</small>
                  </div>
                  <button
                    aria-label={items[current] + ' 해제'}
                    onClick={() => send({ type: 'market', op: 'unequip', slot })}
                  >
                    해제
                  </button>
                </div>
              ) : (
                <small>장착한 장비가 없습니다.</small>
              )}
              {choices.map(
                (item) =>
                  isGear(item) && (
                    <div className="mktProduct" key={item}>
                      <Mark item={item} />
                      <div>
                        <b>
                          {items[item]} ×{itemCount(me, item)}
                        </b>
                        <small>{description(item)}</small>
                      </div>
                      <button
                        aria-label={items[item] + ' 장착'}
                        disabled={me.level < gear[item].level}
                        onClick={() => send({ type: 'market', op: 'equip', item })}
                      >
                        {current ? '교체' : '장착'}
                      </button>
                    </div>
                  ),
              )}
            </section>
          )
        })}
      </div>
      <p>장비를 교체하면 기존 부품은 가방으로 돌아옵니다. 무기 부품은 기본 무기 강화와 별개로 적용됩니다.</p>
    </>
  )
}

function Stand({ view, send }: Props) {
  const { me, market } = view
  const [item, select] = useState<Item>('ore')
  const [amount, quantity] = useState('1')
  const [total, price] = useState('')
  const [confirm, ask] = useState(false)
  const stock = itemCount(me, item)
  const limit = Math.min(maxQuantity, stock)
  const own = market.listings.filter((l) => l.seller === me.id)
  const valid =
    Number.isInteger(+amount) &&
    +amount > 0 &&
    +amount <= limit &&
    Number.isInteger(+total) &&
    +total >= 2 &&
    +total <= maxPrice &&
    own.length < listingLimit
  return (
    <div className="cols two">
      <section>
        <div className="mktRow">
          <b>팔 물건 올리기</b>
          <span>
            {own.length} / {listingLimit}칸
          </span>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (valid) ask(true)
          }}
          onChange={() => ask(false)}
        >
          <select
            aria-label="위탁 판매 품목"
            value={item}
            onChange={(e) => {
              select(e.target.value as Item)
              quantity('1')
            }}
          >
            {itemKeys.map((k) => (
              <option key={k} value={k}>
                {items[k]} · 보유 {fmt(itemCount(me, k))}개
              </option>
            ))}
          </select>
          <div className="mktFields">
            <label>
              판매 수량
              <input
                type="number"
                min={1}
                max={limit}
                required
                value={amount}
                onChange={(e) => quantity(e.target.value)}
              />
            </label>
            <label>
              총 판매가
              <input
                type="number"
                required
                min={2}
                max={maxPrice}
                placeholder="2 이상"
                value={total}
                onChange={(e) => price(e.target.value)}
              />
            </label>
          </div>
          <small>판매 수수료 5% · 크레딧 단위로 올림</small>
          {valid && (
            <div className="mktRow">
              판매 시 정산액 <b>{fmt(+total - saleFee(+total))} 크레딧</b>
            </div>
          )}
          {confirm && valid ? (
            <div className="mktCheck">
              <div>
                {items[item]} ×{amount} · 총 {fmt(+total)} 크레딧
              </div>
              <button type="button" onClick={() => ask(false)}>
                돌아가기
              </button>
              <button
                type="button"
                onClick={() => {
                  send({ type: 'market', op: 'list', item, amount: +amount, price: +total })
                  ask(false)
                  price('')
                }}
              >
                등록 확정
              </button>
            </div>
          ) : (
            <button className="mktWide" type="submit" disabled={!valid}>
              판매 등록
            </button>
          )}
        </form>
      </section>
      <section>
        <h3>내가 팔고 있는 물건</h3>
        {!own.length && <p>아직 올린 물건이 없습니다.</p>}
        {own.map((l) => (
          <div className="mktProduct" key={l.id}>
            <Mark item={l.item} />
            <div>
              <b>
                {items[l.item]} ×{l.amount}
              </b>
              <small>
                {fmt(l.price)} 크레딧 · 남은 시간 {left(l.expires - view.now)}
              </small>
            </div>
            <button onClick={() => send({ type: 'market', op: 'cancel', id: l.id })}>판매 취소</button>
          </div>
        ))}
        <p>48시간 동안 등록됩니다. 판매 금액과 취소·만료 물품은 접속 여부와 관계없이 지급합니다.</p>
      </section>
    </div>
  )
}

function Bazaar({ view, send }: Props) {
  const [id, choose] = useState('')
  const [filter, select] = useState('')
  const rows = view.market.listings
    .filter((l) => l.seller !== view.me.id && (!filter || l.item === filter))
    .sort((a, b) => a.price / a.amount - b.price / b.amount)
  return (
    <>
      <div className="mktRow">
        <select aria-label="판매 품목 필터" value={filter} onChange={(e) => select(e.target.value)}>
          <option value="">모든 물품</option>
          {itemKeys.map((k) => (
            <option key={k} value={k}>
              {items[k]}
            </option>
          ))}
        </select>
        <small>단가 낮은 순 · {rows.length}건</small>
      </div>
      {rows.length === 0 && <p>다른 플레이어가 올린 물품이 없습니다. 팔기 탭에서 첫 물품을 등록해 보세요.</p>}
      <div className="mktList">
        {rows.map((l) => (
          <div key={l.id}>
            <div className="mktProduct">
              <Mark item={l.item} />
              <div>
                <b>
                  {items[l.item]} ×{l.amount}
                </b>
                <small>{description(l.item)}</small>
                <small>
                  {l.name} · {left(l.expires - view.now)} 남음
                </small>
              </div>
              <button disabled={l.price > view.me.credits} onClick={() => choose(l.id)}>
                구매
                <small>
                  <Coins />
                  {fmt(l.price)}
                </small>
              </button>
            </div>
            {l.id === id && (
              <div className="mktCheck">
                <div>
                  {l.amount}개 전부 <b>{fmt(l.price)} 크레딧</b>
                </div>
                <button onClick={() => choose('')}>취소</button>
                <button
                  disabled={l.price > view.me.credits}
                  onClick={() => {
                    send({ type: 'market', op: 'buy', id: l.id })
                    choose('')
                  }}
                >
                  구매 확정
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  )
}

export default function Market(props: Props) {
  const [tab, select] = useState<keyof typeof tabs>(props.trading ? 'buy' : 'craft')
  const { view, send, close } = props
  const { market, me } = view
  const last = useFresh(view)
  return (
    <section className="mkt">
      {me.zone !== 0 ? (
        <button
          className="mktWide"
          disabled={me.carrying}
          onClick={() => {
            send({ type: 'travel', zone: 0 })
            close()
          }}
        >
          중앙홀로 귀환
        </button>
      ) : (
        <>
          <nav>
            {(props.trading ? (['buy', 'sell', 'log'] as const) : (['craft', 'gear'] as const)).map((k) => {
              const Icon = icons[k]
              return (
                <button key={k} aria-pressed={tab === k} onClick={() => select(k)}>
                  <Icon />
                  {tabs[k]}
                </button>
              )
            })}
          </nav>
          {last && (
            <div role="status" className="mktNotice">
              {last}
            </div>
          )}
          {tab === 'craft' && <Workbench {...props} />}
          {tab === 'gear' && <Outfit {...props} />}
          {tab === 'buy' && <Bazaar {...props} />}
          {tab === 'sell' && <Stand {...props} />}
          {tab === 'log' && (
            <>
              <h3>나의 위탁 거래 · 최근 12건</h3>
              {market.history.length === 0 && <p>거래 기록이 없습니다.</p>}
              {market.history.map((r, i) => (
                <div className="mktProduct" key={i}>
                  <Mark item={r.item} />
                  <div>
                    <b>
                      {items[r.item]} ×{r.amount} · {r.kind}
                    </b>
                    <small>{new Date(r.time + 32400000).toISOString().slice(5, 16).replace('T', ' ')}</small>
                  </div>
                  <span className={r.credits < 0 ? 'low' : 'ok'}>
                    {r.credits ? (r.credits > 0 ? '+' : '') + fmt(r.credits) : '가방 반환'}
                  </span>
                </div>
              ))}
            </>
          )}
        </>
      )}
    </section>
  )
}
