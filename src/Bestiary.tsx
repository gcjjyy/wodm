import { useState } from 'react'
import { BookOpen, Crosshair, Footprints, MapPin, ShieldCheck, Swords } from 'lucide-react'
import { areaIndex, areas } from '../shared/expedition'
import { isDungeon, isPvP, paths, zones } from '../shared/catalog'
import { beastEntry, beastPath } from '../shared/beasts'
import { archives, gatherings, mats } from '../shared/gear'
import { distance } from '../shared/physics'
import type { View, Cmd } from '../shared/protocol'
import './bestiary.css'

type Props = { view: View; send: (cmd: Cmd) => void; travel: (zone: number) => void; close: () => void }
export default function Bestiary({ view, send, travel, close }: Props) {
  const b = view.me
  const [i, setRegion] = useState(Math.max(0, areaIndex(b.zone)))
  const [dungeon, down] = useState(isDungeon(b.zone))
  const [v, pick] = useState(view.mobs.find((m) => !m.boss && m.id === b.target)?.variant ?? 0)
  const zone = i + 1 + (dungeon ? 8 : 0),
    area = areas[i],
    here = zone === b.zone
  const spec = beastEntry(zone, v)!
  const points = beastPath(v)
  const mobs = here ? view.mobs.filter((m) => !m.boss && m.variant === v && m.hp > 0) : []
  const nearest = mobs.slice().sort((a, c) => distance(a, b) - distance(c, b))[0]
  const risk = isPvP(zone)
  const [common] = gatherings[i][0]
  const loot = spec.drop < 0 ? '기록편' : mats[spec.drop]
  const move = (index: number) => {
    if (!here) return travel(zone)
    send({ type: 'move', ...points[index] })
    close()
  }
  const danger = risk ? <Swords /> : <ShieldCheck />
  return (
    <div className="field-guide">
      <header>
        <BookOpen />
        <h2>지역 사냥 도감</h2>
        <small>32종</small>
      </header>
      <div className="guide-regions">
        {areas.map((a, n) => (
          <button key={n} aria-pressed={i === n} onClick={() => setRegion(n)}>
            {a.name}
          </button>
        ))}
      </div>
      <div className="guide-depth">
        <button aria-pressed={!dungeon} onClick={() => down(false)}>
          지상 · {area.name}
        </button>
        <button aria-pressed={dungeon} onClick={() => down(true)}>
          지하 · {area.dungeon}
        </button>
      </div>
      <div className="guide-danger" data-hot={risk}>
        {danger}
        {risk ? '선공 시 범죄 · PvP 가능' : '보호 지역'} <code>{paths[zone]}</code>
      </div>
      <div className="guide-creatures">
        {area.mobs.map((name, n) => (
          <button key={name} aria-pressed={n === v} onClick={() => pick(n)}>
            {name}
            <small>{beastEntry(zone, n)!.site}</small>
          </button>
        ))}
      </div>
      <article>
        <div>
          <h3>
            <MapPin />
            {spec.name} <small>Lv.{area.level + (dungeon ? 2 : 0) + (v % 3)}</small>
          </h3>
          <strong>
            {spec.move} · {spec.every}타마다
          </strong>
          <p>{spec.effect}</p>
          <p className="guide-tip">{spec.counter}</p>
          <p>
            머리 위에 기술 이름이 뜨면 1.6m 이상 이동하거나 방어하세요. 특수 효과를 피하면 적이 잠시
            느려집니다.
          </p>
          <small>
            지역 재료 · {mats[common]}
            <br />
            추가 기회 · {loot} 25% {v === 0 && spec.drop !== -1 ? ' · 기록편 25%' : ''}
          </small>
          {v === 0 && <p>기록편이 네 번 연속 나오지 않으면 다음 한 장은 확정입니다.</p>}
        </div>
        <div>
          <h3>
            <Footprints />
            출몰 경로
          </h3>
          <svg
            className="guide-map"
            role="img"
            aria-label={spec.name + ' 출몰지 세 곳과 입구'}
            viewBox="-22 -22 44 44"
          >
            {[-15, -10, -5, 0, 5, 10, 15].map((n) => (
              <path key={n} d={'M-21 ' + n + 'H21M' + n + ' -21V21'} stroke="#3a554d" strokeWidth=".14" />
            ))}
            <path
              d={'M0 10 ' + points.map((p) => 'L' + p.x + ' ' + p.z).join(' ')}
              stroke="#edcd92"
              strokeDasharray=".9 .65"
              strokeWidth=".32"
              fill="none"
            />
            <text x="0" y="14" textAnchor="middle">
              입구
            </text>
            {points.map(({ x, z }, n) => (
              <g key={n}>
                <circle cx={x} cy={z} r="1.8" fill="#e9c78c" />
                <text x={x} y={z + 0.76} textAnchor="middle" fill="#1d2422">
                  {n + 1}
                </text>
              </g>
            ))}
            {mobs.map((m) => (
              <circle key={m.id} cx={m.x} cy={m.z} r="2.25" fill="none" stroke="#f78a5b" strokeWidth=".32" />
            ))}
            {here && <circle cx={b.x} cy={b.z} r=".95" fill="#78ffde" stroke="#163c31" strokeWidth=".27" />}
          </svg>
          {here ? (
            <>
              <small>청록 · 나　주황 · 현재 출현 {mobs.length}마리</small>
              <div className="guide-route">
                {points.map((pt, n) => (
                  <button key={n} onClick={() => move(n)}>
                    {n + 1}번 걷기<small>{Math.ceil(distance(b, pt))}m</small>
                  </button>
                ))}
              </div>
              <button
                className="guide-action"
                disabled={!nearest}
                onClick={() => {
                  if (nearest) {
                    send({ type: 'attack', id: nearest.id })
                    close()
                  }
                }}
              >
                <Crosshair />
                {nearest ? '가까운 ' + spec.name + ' 공격' : '재출현 대기 중'}
              </button>
            </>
          ) : (
            <button className="guide-action" onClick={() => travel(zone)}>
              {zones[zone]} 이동
            </button>
          )}
        </div>
      </article>
      <footer>
        우두머리 · {area.boss}　/　도안 조각 {b.gear?.shards[i] ?? 0}장
        <br />
        {archives[i].name} · 복원 조각 {b.gear?.fragments?.[i] ?? 0} · 원본 {b.gear?.originals?.[i] ?? 0}　[U]
        복원
      </footer>
    </div>
  )
}
