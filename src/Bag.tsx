import { useState, type ReactNode } from 'react'
import {
  Boxes,
  CircuitBoard,
  Cross,
  Disc3,
  FlaskRound,
  Gem,
  Hammer,
  Home,
  LogOut,
  Package,
  Shield,
  Shirt,
  Sparkles,
  Swords,
  Wrench,
} from 'lucide-react'
import type { View } from '../shared/protocol'
import { jobs, races, zones } from '../shared/catalog'
import { catalogue, gatherings, gearSlots, grades, mats, slotNames } from '../shared/gear'
import { isGear, itemCount, itemKeys, items } from '../shared/market'
import { Portrait } from './Creator'
import { description } from './Market'
import type { Action } from './guide'

type Entry = {
  id: string
  name: string
  count: number
  icon: ReactNode
  about: string
  tone?: string
  action?: [string, () => void, boolean?]
}
const found = (m: number) =>
  gatherings.flatMap((bill, i) => (bill.some(([k]) => k === m) ? [zones[i + 1]] : [])).join(', ')

export default function Bag({
  view,
  weapon,
  act,
  open,
  drink,
  quit,
}: {
  view: View
  weapon: string
  act: (a: Action) => void
  open: (panel: string) => void
  drink: () => void
  quit: () => void
}) {
  const m = view.me,
    home = m.zone === 0
  const [chosen, choose] = useState('potions')
  const slots = gearSlots(m)
  const use: Entry[] = [
    {
      id: 'potions',
      name: items.potions,
      count: m.potions,
      icon: <FlaskRound />,
      tone: 'red',
      about: '마시면 체력을 18% 회복합니다. 전투 중에는 Q를 누르세요.',
      action: m.potions
        ? ['마시기', drink, m.hp >= m.maxHp || m.potionAt > view.now]
        : ['물약 사러 가기', () => act('shop')],
    },
    {
      id: 'kit-rescue',
      name: '구조 키트',
      count: m.field?.kits ?? 1,
      icon: <Cross />,
      tone: 'green',
      about: '쓰러진 동료를 일으킵니다. 동료 곁에서 이름을 누르세요.',
      action: ['더 구하기', () => open('escapeDisk')],
    },
    {
      id: 'disk-return',
      name: '귀환 디스크',
      count: m.field?.disks ?? 1,
      icon: <Disc3 />,
      tone: 'blue',
      about: '전투 중에도 4초 동안 집중하면 중앙홀로 돌아갑니다.',
      action: [home ? '더 구하기' : '사용하기', () => open('escapeDisk')],
    },
  ]
  const materials: Entry[] = [
    {
      id: 'ore',
      name: items.ore,
      count: m.ore,
      icon: <Gem />,
      tone: 'gold',
      about: '무기 강화와 제작에 두루 쓰입니다. 몬스터를 잡으면 나옵니다.',
      action: ['무기 강화', () => act('forge')],
    },
    ...itemKeys
      .filter((k) => k !== 'ore' && k !== 'potions' && itemCount(m, k) > 0)
      .map((k): Entry => ({
        id: k,
        name: items[k],
        count: itemCount(m, k),
        icon: isGear(k) ? <Sparkles /> : k === 'circuit' ? <CircuitBoard /> : <Wrench />,
        tone: isGear(k) ? 'gold' : undefined,
        about: description(k) + (isGear(k) ? ' · 장착할 수 있는 부품입니다.' : ''),
        action: [isGear(k) ? '장착하기' : '제작하러 가기', () => act('market')],
      })),
    ...mats.flatMap((name, i): Entry[] =>
      m.gear?.stock[i]
        ? [
            {
              id: 'mat' + i,
              name,
              count: m.gear.stock[i],
              icon: <Boxes />,
              about: '장비 제작 재료입니다.' + (found(i) ? ' 얻는 곳: ' + found(i) : ''),
              action: ['장비 제작', () => act('gear')],
            },
          ]
        : [],
    ),
  ]
  const pieces: Entry[] = (m.gear?.items ?? [])
    .filter((i) => !i.stored)
    .map((i) => {
      const d = catalogue[i.spec]
      return {
        id: 'gear' + i.id,
        name: d.name + (i.plus ? ' +' + i.plus : ''),
        count: 1,
        icon: d.slot === 0 ? <Swords /> : d.slot === 1 ? <Shield /> : <Shirt />,
        tone: 'grade' + d.grade,
        about:
          (i.slot === undefined ? '' : '착용 중 · ') +
          grades[d.grade] +
          ' ' +
          slotNames[i.slot ?? d.slot] +
          ' · 내구도 ' +
          i.durability +
          '/100',
        action: ['장비 관리', () => act('gear')],
      }
    })
  const all = [...use, ...materials, ...pieces]
  const item = all.find((e) => e.id === chosen) ?? all[0]
  const shelf = (title: string, list: Entry[], empty?: ReactNode) => (
    <section className="shelf">
      <h3>{title}</h3>
      {list.length ? (
        <div className="slots">
          {list.map((e) => (
            <button
              key={e.id}
              className={'slot ' + (e.tone ?? '')}
              data-none={!e.count}
              aria-pressed={item.id === e.id}
              onClick={() => choose(e.id)}
            >
              {e.icon}
              <span>{e.name}</span>
              {!e.id.startsWith('gear') && <b>{e.count}</b>}
            </button>
          ))}
        </div>
      ) : (
        empty
      )}
    </section>
  )
  return (
    <div className="bag">
      <aside className="heroCard">
        <div className="heroFace">
          <Portrait race={m.race} />
          <b>{m.level}</b>
        </div>
        <strong>{m.name}</strong>
        <small>
          {races[m.race].name} {jobs[m.job].name}
          {m.badge ? ' · ' + m.badge : ''}
        </small>
        <dl>
          <dt>경험치</dt>
          <dd>
            {m.xp} / {m.nextXp}
          </dd>
          <dt>체력</dt>
          <dd>{m.maxHp}</dd>
          <dt>마나</dt>
          <dd>{m.maxMp}</dd>
          <dt>기본 무기</dt>
          <dd className={m.broken ? 'diffDown' : ''}>
            {weapon} +{m.plus}
            {m.broken ? ' (수리 필요)' : ''}
          </dd>
        </dl>
        <button onClick={() => act('forge')}>
          <Hammer />
          무기 강화
        </button>
        {!home && (
          <button onClick={() => act('go:0')}>
            <Home />
            중앙홀로 귀환
          </button>
        )}
        <button className="quiet" onClick={quit}>
          <LogOut />
          캐릭터 선택으로
        </button>
      </aside>
      <div className="shelves">
        <div className="shelfScroll">
          {shelf('바로 쓰는 물건', use)}
          {shelf('재료', materials)}
          {shelf(
            '장비 ' + slots.bag + '/' + slots.capacity,
            pieces,
            <button className="emptyCall" onClick={() => act('gear')}>
              <Package />
              아직 장비가 없습니다. 첫 장비를 무료로 받으세요
            </button>,
          )}
        </div>
        <div className="itemInfo" aria-live="polite">
          <span className={'slot ' + (item.tone ?? '')}>{item.icon}</span>
          <div>
            <strong>
              {item.name} <small>{item.count}개</small>
            </strong>
            <p>{item.about}</p>
          </div>
          {item.action && (
            <button className="gold" disabled={item.action[2]} onClick={item.action[1]}>
              {item.action[0]}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
