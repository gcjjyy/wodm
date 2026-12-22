import { itinerary } from '../shared/path'
import type { Point } from '../shared/physics'
import { Journal } from './Relay'
import { chart, paths, extent } from './wilderness'
import { useState, useEffect, useRef } from 'react'
import { isPvP, zones } from '../shared/catalog'
import { areas } from '../shared/expedition'
import { fields, origin, routeAcross, nearest, inland } from '../shared/continent'
import type { View } from '../shared/protocol'
const points = (line: { x: number; z: number }[]) => line.map((p) => p.x + ',' + p.z).join(' ')
export function Continent({ view: v, march }: { view: View; march: (zone: number, pin?: Point) => void }) {
  const b = v.me
  const [target, select] = useState(b.zone === 0 ? 1 : 0)
  const [pin, mark] = useState<Point>()
  const route = routeAcross(b.zone, target)
  const path = [b.zone, ...route.map((e) => e.to)]
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) chart(ref.current)
  }, [])
  const here = origin(b.zone),
    x = here.x + b.x,
    z = here.z + b.z
  const plan = itinerary(b.zone, b, target, pin)
  const line = [{ x, z }, ...(plan?.line ?? [])]
  const length = Math.round(
    line.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - line[i].x, p.z - line[i].z), 0),
  )
  const deny = b.carrying || Math.max(b.pvpUntil ?? 0, b.detainedUntil ?? 0, b.shieldUntil ?? 0) > v.now
  return (
    <section className="continent">
      <div
        className="landGrid"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const a = extent.x + (extent.w * (e.clientX - r.left)) / r.width,
            c = extent.z + (extent.h * (e.clientY - r.top)) / r.height
          if (inland(a, c) < 4) return
          const zone = nearest(a, c)
          select(zone)
          mark({ x: a - origin(zone).x, z: c - origin(zone).z })
        }}
      >
        <canvas ref={ref} width={extent.w / 4} height={extent.h / 4} />
        <svg viewBox="-320 -800 1840 1200" preserveAspectRatio="none">
          {paths.map((road, i) => (
            <polyline
              key={i}
              points={points(road)}
              fill="none"
              stroke="#ddcb91"
              strokeOpacity=".7"
              strokeWidth="5"
            />
          ))}
          <polyline
            points={points(line)}
            stroke="#ffef95"
            strokeDasharray="17 8"
            strokeWidth="9"
            fill="none"
          />
          {pin && (
            <circle
              cx={origin(target).x + pin.x}
              cy={origin(target).z + pin.z}
              r="20"
              stroke="#fff"
              strokeWidth="6"
              fill="#e68c29"
            />
          )}
          <circle cx={x} cy={z} r="17" stroke="#103b37" fill="#67ffda" strokeWidth="6" />
        </svg>
        <span className="compass">↑ 북</span>
        {fields.map((id) => (
          <button
            key={id}
            aria-pressed={target === id}
            onClick={(e) => {
              e.stopPropagation()
              mark(undefined)
              select(id)
            }}
            style={{
              left: ((origin(id).x - extent.x) / extent.w) * 100 + '%',
              top: ((origin(id).z - extent.z) / extent.h) * 100 + '%',
            }}
          >
            <span>{zones[id]}</span>
            <small>
              {id ? 'Lv.' + areas[id - 1].level : '마을'}
              {isPvP(id) ? ' ⚔' : ''}
            </small>
          </button>
        ))}
      </div>
      <small>● 내 위치　⚔ 자유 PvP　땅을 눌러 목적지 지정</small>
      <p>
        {path.map((id) => zones[id]).join(' › ')} {length > 0 && ' · 약 ' + length + 'm'}
      </p>
      {route.some((e) => e.warn) && <p className="danger">분쟁 지역 경계에서 입장을 확인합니다.</p>}
      <button className="gold" disabled={!plan || !!deny || length < 2} onClick={() => march(target, pin)}>
        {deny
          ? '이동 제한 중'
          : !plan
            ? '목적지를 다시 선택하세요'
            : pin
              ? '표식까지 자동 이동'
              : route.length
                ? zones[target] + '까지 자동 이동'
                : '거점으로 이동'}
      </button>
      <Journal b={b} focus={target || b.zone || 1} key={target} />
    </section>
  )
}
