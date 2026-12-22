import { Journal } from './Relay'
import { useState } from 'react'
import { isPvP, zones } from '../shared/catalog'
import { areas } from '../shared/expedition'
import { layout, origin, routeAcross } from '../shared/continent'
import type { View } from '../shared/protocol'
const biomes = [
  '#647331',
  '#326b42',
  '#8b4c25',
  '#276269',
  '#445287',
  '#74513d',
  '#754343',
  '#62456c',
  '#39426d',
]
export function Continent({ view: v, march }: { view: View; march: (zone: number) => void }) {
  const b = v.me
  const [target, select] = useState(b.zone === 0 ? 1 : 0)
  const route = routeAcross(b.zone, target)
  const path = [b.zone, ...route.map((e) => e.to)]
  const coords = (zone: number) => {
    const p = origin(zone)
    return [p.x + 21, p.z + 63]
  }
  const [x, z] = coords(b.zone)
  const deny = b.carrying || Math.max(b.pvpUntil ?? 0, b.detainedUntil ?? 0, b.shieldUntil ?? 0) > v.now
  return (
    <section className="continent">
      <div className="landGrid">
        {layout.flat().map((id, i) =>
          id === null ? (
            <div className="landNorth" key="n">
              ↑ 북
            </div>
          ) : (
            <button
              key={i}
              aria-pressed={target === id}
              onClick={() => select(id)}
              style={{ background: 'linear-gradient(152deg,' + biomes[id] + ',#0b1a20)' }}
            >
              <span>{zones[id]}</span>
              <small>
                {id ? 'Lv.' + areas[id - 1].level : '마을'}
                {isPvP(id) ? ' ⚔' : ''}
              </small>
            </button>
          ),
        )}
        <svg viewBox="0 0 210 84" preserveAspectRatio="none">
          <polyline
            points={[[x + b.x, z + b.z], ...path.slice(1).map((id) => coords(id))]
              .map(([a, c]) => a + ',' + c)
              .join(' ')}
            stroke="#fac777"
            strokeDasharray="1.8 1.1"
            strokeWidth=".7"
            fill="none"
          />
          <circle cx={x + b.x} cy={z + b.z} r="2.2" stroke="#0b3131" fill="#67ffda" strokeWidth=".7" />
        </svg>
      </div>
      <small>● 내 위치　⚔ 자유 PvP　점선은 이동 방향</small>
      <p>{path.map((id) => zones[id]).join(' › ')}</p>
      {route.some((e) => e.warn) && <p className="danger">분쟁 지역 경계에서 입장을 확인합니다.</p>}
      <button className="gold" disabled={!route.length || !!deny} onClick={() => march(target)}>
        {deny ? '이동 제한 중' : route.length ? zones[target] + '까지 걸어가기' : '현재 지역'}
      </button>
      <Journal b={b} focus={target || b.zone || 1} key={target} />
    </section>
  )
}
