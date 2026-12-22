import { relayAt, recovered } from '../shared/relays'
import { useState, useEffect, useRef, useMemo } from 'react'
import { zones, npcs } from '../shared/catalog'
import { patrol, resident, townsfolk, villageBlocks } from '../shared/town'
import { roads } from '../shared/journey'
import { seasonPoints } from '../shared/season'
import { distance, pillars, type Point } from '../shared/physics'
import { routeTo } from '../shared/path'
import {
  nextDuty,
  booth,
  bazaar,
  campSite,
  campNames,
  campTasks,
  canCamp,
  atCamp,
  campState,
  campGoal,
  campPay,
  provisions,
  nightWatch,
} from '../shared/camp'
import type { Controls } from './Dialogue'
import { mapTexture } from './environment'
import './atlas.css'
type Place = Point & { name: string; open?: string; live?: string }
export type Walk = (p: Place) => void
export function LocalMap({ view: v, send, act, walk }: Controls & { walk: Walk }) {
  const b = v.me,
    z = b.zone
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const map = mapTexture(z, 512)
    if (map) {
      ref.current?.getContext('2d')?.drawImage(map.image, 0, 0)
      map.dispose()
    }
  }, [z])
  const list: Place[] = []
  npcs.forEach((n, i) => {
    if (n.zone === z) list.push({ ...n, name: n.name + ' · ' + n.role, open: 'npc' + i })
  })
  const relay = relayAt(b)
  if (relay)
    list.push({
      ...relay,
      z: relay.z + 1.6,
      name: relay.name + (recovered(b, z) ? ' · 휴식' : ' · 유적 복원'),
    })
  if (canCamp(z)) list.push({ ...campSite, name: campNames[z - 1] + ' · 보급', open: 'camp' })
  for (const p of seasonPoints(z, v.festival)) list.push({ ...p, open: 'season' })
  for (const r of roads(z, v.ballot.active, v.now)) list.push({ ...r, open: 'road-' + r.zone })
  if (z === 0)
    list.push(
      { ...booth, name: '시간제 노점', open: 'booth' },
      { x: 10.5, z: 1, name: '장비 공방', open: 'gear' },
      { x: 0, z: -6, name: '전시대', open: 'gallery' },
    )
  if (z === 3) list.push({ x: 0, z: 15, name: '검수대' })
  const duty = nextDuty(b, v.now)
  if (duty?.kind === 'visit') list.push({ ...duty, open: 'camp' })
  const pin = v.social.meetup,
    party = v.social.party
  const live: Place[] = []
  if (!z)
    townsfolk.forEach((_, i) =>
      live.push({
        ...patrol(i, v.now),
        name: resident(i, v.now).name,
        open: 'walker-' + i,
        live: 'walker-' + i,
      }),
    )
  for (const p of v.players)
    if (p.id !== b.id && party?.members.some((m) => m.id === p.id && m.online))
      live.push({ x: p.x, z: p.z, name: p.name, live: p.id })
  const [choice, pick] = useState<Place>()
  const pinSelected = !choice && pin?.zone === z
  const dest = choice?.live
    ? live.find((p) => p.live === choice.live)
    : (choice ?? (pinSelected ? { ...pin, name: '파티 합류' } : list[0]))
  const path = useMemo(() => (dest ? routeTo(z, b, dest) : []), [z, b.x, b.z, dest?.x, dest?.z])
  if (z === 17 || b.field?.practice !== undefined) return null
  return (
    <section className="atlas">
      <div>
        <div className="atlasMap">
          <canvas ref={ref} width={512} height={512} />
          <svg
            viewBox="-24 -24 48 48"
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              pick({
                x: Math.round(((e.clientX - r.left) * 48) / r.width - 24),
                z: Math.round(((e.clientY - r.top) * 48) / r.height - 24),
                name: '지정 지점',
              })
            }}
          >
            {!z && (
              <g fill="#342d23" stroke="#d2ae70" strokeWidth=".22">
                <rect x="-5.2" y="-21" width="10.4" height="14.5" />
                {villageBlocks.map(([x, y, w, h]) => (
                  <rect key={x + ',' + y} x={x - w} y={y - h} width={w * 2} height={h * 2} />
                ))}
              </g>
            )}
            {pillars(z).map((p) => (
              <circle key={p.x} cx={p.x} cy={p.z} r="1.08" fill="#ac9281" />
            ))}
            {v.mobs
              .filter((m) => m.hp > 0)
              .map((m) => (
                <circle key={m.id} cx={m.x} cy={m.z} r={m.boss ? 1 : 0.42} fill="#ff705b" />
              ))}
            <polyline
              points={[b, ...path].map((p) => p.x + ',' + p.z).join(' ')}
              stroke="#ffd37d"
              strokeWidth=".46"
              strokeDasharray=".9 .4"
              fill="none"
            />
            {list.map((p, i) => (
              <g
                key={i}
                transform={'translate(' + p.x + ' ' + p.z + ')'}
                onClick={(e) => {
                  e.stopPropagation()
                  pick(p)
                }}
              >
                <circle r="1.62" fill={dest?.name === p.name ? '#ffce71' : '#faeed6'} />
                <text y=".76" textAnchor="middle" fontSize="2.25" fontWeight="bold">
                  {i + 1}
                </text>
              </g>
            ))}
            {live.map((p) => (
              <g
                key={p.live}
                transform={'translate(' + p.x + ' ' + p.z + ')'}
                onClick={(e) => {
                  e.stopPropagation()
                  pick(p)
                }}
              >
                <title>{p.name}</title>
                {p.open ? (
                  <circle r=".85" fill="#ffac63" stroke="#281407" strokeWidth=".2" />
                ) : (
                  <path
                    d="M0 -1.45 L1.25 0 0 1.45 -1.25 0Z"
                    fill="#70caff"
                    stroke="#08243a"
                    strokeWidth=".22"
                  />
                )}
              </g>
            ))}
            {pin?.zone === z && (
              <g
                transform={'translate(' + pin.x + ' ' + pin.z + ')'}
                onClick={(e) => {
                  e.stopPropagation()
                  pick({ ...pin, name: '합류 지점' })
                }}
              >
                <path d="M0 0V-4H3L2 -3 3 -2H0" fill="#e29cff" stroke="#fff" strokeWidth=".25" />
              </g>
            )}
            {dest && (
              <circle
                cx={dest.x}
                cy={dest.z}
                r="2"
                fill="none"
                stroke="#ffc753"
                strokeWidth=".32"
                pointerEvents="none"
              />
            )}
            <circle
              cx={b.x}
              cy={b.z}
              r=".85"
              stroke="#032428"
              strokeWidth=".23"
              fill="#50ffda"
              pointerEvents="none"
            />
          </svg>
        </div>
        <small>
          {Math.max(Math.abs(b.x), Math.abs(b.z)) > 24 && (
            <button onClick={() => walk({ x: 0, z: 4, name: zones[z] })}>
              거점까지 {Math.round(Math.hypot(b.x, b.z - 4))}m · 돌아가기
            </button>
          )}
          북쪽 ↑　<span>● 나</span>　<b>● 적</b>　{!z && <em>● 주민 </em>}
          {party && <i>◆ 파티</i>}
        </small>
      </div>
      <div className="atlasList">
        <strong>어디로 갈까요?</strong>
        {live
          .filter((p) => !p.open)
          .map((p) => (
            <button
              className="partyDot"
              key={p.live}
              onClick={() => pick(p)}
              aria-pressed={dest?.live === p.live}
            >
              ◆ {p.name}
            </button>
          ))}
        {list.map((p, i) => (
          <button key={i} aria-pressed={dest?.name === p.name} onClick={() => pick(p)}>
            {i + 1}　{p.name}
          </button>
        ))}
        {live
          .filter((p) => p.open)
          .map((p) => (
            <button
              key={p.live}
              className="residentDot"
              onClick={() => pick(p)}
              aria-pressed={dest?.live === p.live}
            >
              ● {p.name}
            </button>
          ))}
      </div>
      {pin && (
        <button
          className="mapPin"
          onClick={() => (pin.zone === z ? walk({ ...pin, name: '파티 합류' }) : act(`go:${pin.zone}`))}
        >
          ⚑ {pin.by} · {zones[pin.zone]} {pin.zone === z ? '합류 지점으로 이동' : '지역 이동'} ·{' '}
          {Math.ceil((pin.until - v.now) / 1000)}초
        </button>
      )}
      {!pinSelected && (
        <button className="gold atlasGo" disabled={!path.length} onClick={() => dest && walk(dest)}>
          {dest && path.length
            ? dest.name +
              ' · ' +
              Math.ceil(path.reduce((sum, p, i) => sum + distance(i ? path[i - 1] : b, p), 0)) +
              'm 이동'
            : '지도의 이동 가능한 곳을 선택하세요'}
        </button>
      )}
      {party && (
        <button
          className="mapShare"
          disabled={!path.length || (!!pin && pin.until - v.now > 55000)}
          onClick={() => dest && send({ type: 'social', op: 'meetup', zone: z, x: dest.x, z: dest.z })}
        >
          선택한 지점 파티에 공유 · 60초
        </button>
      )}
    </section>
  )
}
export function Camp({ view: v, act, send, walk }: Controls & { walk: Walk }) {
  const b = v.me,
    z = b.zone,
    i = z - 1,
    s = campState(b, v.now),
    hits = s.hits[i],
    goal = campGoal(z),
    supply = provisions(v.now),
    used = !!(s.orders & (1 << i))
  if (!canCamp(z)) return null
  const duty = nextDuty(b, v.now)
  return (
    <section className="campPanel">
      <h2>{campNames[i]}</h2>
      <p>{campTasks[i]}</p>
      <strong>
        {hits === -2 ? '오늘 의뢰 완료' : Math.max(0, hits) + ' / ' + goal + ' 단계'} · {campPay(z)} Cr + 복원
        조각 1개
      </strong>
      {duty && (
        <div className="duty">
          {duty.kind === 'visit' ? (
            distance(b, duty) <= 2.5 ? (
              <button
                className="gold"
                onClick={() => send({ type: 'field', op: 'inspect', zone: z, step: hits })}
              >
                {duty.name}
              </button>
            ) : (
              <button className="gold" onClick={() => walk({ ...duty, open: 'camp' })}>
                {duty.name} · 이동
              </button>
            )
          ) : duty.kind === 'deliver' ? (
            <button disabled={!b.carrying && !v.disk} onClick={() => act('disk')}>
              {b.carrying ? '남쪽 검수대로' : v.disk ? '청색 디스켓 찾기' : '디스켓 출현 대기'}
            </button>
          ) : (
            <button onClick={() => act('hunt')}>가까운 적 공격</button>
          )}
        </div>
      )}
      {!atCamp(b) ? (
        <button className="gold" onClick={() => walk({ ...campSite, name: campNames[i], open: 'camp' })}>
          야영지로 이동
        </button>
      ) : (
        <>
          {hits !== -2 && !duty && (
            <button
              className="gold"
              onClick={() => send({ type: 'field', op: hits === -1 ? 'enlist' : 'collect', zone: z })}
            >
              {hits === -1 ? '의뢰 수락' : '보상 받기'}
            </button>
          )}
          <h3>
            {supply.label} · 보유 {b.credits} Cr
          </h3>
          <button
            disabled={used || b.credits < supply.price}
            onClick={() => send({ type: 'field', op: 'supply', zone: z, shift: Number(nightWatch(v.now)) })}
          >
            {used ? '오늘 보급 완료' : '앰풀 ' + supply.amount + '개 구매 · ' + supply.price + ' Cr'}
          </button>
        </>
      )}
      <small>야영지별 하루 한 번 · 한국 시간 05시 초기화 · 06시와 18시 교대</small>
    </section>
  )
}
export function Booth({
  view: v,
  send,
  walk,
  personal,
}: Pick<Controls, 'view' | 'send'> & { walk: Walk; personal: () => void }) {
  const b = v.me,
    rate = bazaar(v.now),
    bought = !!((campState(b, v.now).bought ?? 0) & rate.slot)
  return (
    <section className="campPanel">
      <h3>중앙홀 서쪽 장터에서 엽니다</h3>
      <small>한국 시간 {rate.clock} · 영업 시간마다 1회 구매</small>
      <p>
        06:00 – 12:00　광석 3개 · 36 Cr
        <br />
        18:00 – 24:00　앰풀 5개 · 45 Cr
      </p>
      <strong>
        {rate.label} · 보유 {b.credits} Cr
      </strong>
      {rate.slot !== 0 &&
        (distance(b, booth) > 3 ? (
          <button className="gold" onClick={() => walk({ ...booth, name: '서쪽 노점', open: 'booth' })}>
            노점으로 이동
          </button>
        ) : (
          <button
            className="gold"
            disabled={bought || b.credits < rate.price}
            onClick={() => send({ type: 'field', op: 'booth', slot: rate.slot })}
          >
            {bought ? '이번 영업 구매 완료' : rate.label + ' 구매 · ' + rate.price + ' Cr'}
          </button>
        ))}
      <p>플레이어가 직접 올린 물건과 제작 의뢰는 개인 상점에 있습니다.</p>
      <button onClick={personal}>개인 상점 열기</button>
    </section>
  )
}
