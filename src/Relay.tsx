import { useState } from 'react'
import { fileName, relayAt, relays, recovered, inRelay, fragmentReward, fileReward } from '../shared/relays'
import { zones, isPvP } from '../shared/catalog'
import type { Self } from '../shared/protocol'
import type { Controls } from './Dialogue'
import type { Walk } from './Atlas'
export function Journal({ b, focus }: { b: Self; focus: number }) {
  const [selected, select] = useState<number>()
  const entry = relays[(selected ?? focus) - 1] ?? relays[0]
  const done = relays.filter((r) => recovered(b, r.zone)).length
  return (
    <div className="relayJournal">
      <div>
        <strong>{fileName(b)}</strong>
        <small>유적 기록 {done} / 8</small>
      </div>
      <div>
        {relays.map((r) => (
          <button
            key={r.zone}
            type="button"
            aria-label={zones[r.zone] + ' 기록'}
            aria-pressed={entry.zone === r.zone}
            onClick={() => select(r.zone)}
          >
            {recovered(b, r.zone) ? r.letter : r.zone}
          </button>
        ))}
      </div>
      <p>
        <b>
          {zones[entry.zone]} · {entry.name}
        </b>
        <br />
        {recovered(b, entry.zone) ? entry.story : '주변 지도에서 유적을 선택해 걸어가세요.'}
      </p>
      {done === 8 ? (
        <p className="restored">
          C:\&gt; ECHO 어서 오세요, 도스박물관입니다.
          <br />
          파일 복원 완료 · +{fileReward} Cr 지급됨
        </p>
      ) : (
        <small>여덟 글자를 모두 복원하면 {fileReward} Cr을 받습니다.</small>
      )}
    </div>
  )
}
export function Relay({ view: v, send, walk }: Controls & { walk: Walk }) {
  const b = v.me,
    r = relayAt(b)
  if (!r) return <p>유적이 있는 지상 필드에서 이용하세요.</p>
  const wait = Math.ceil(((b.field?.restedUntil ?? 0) - v.now) / 1000)
  const unavailable = b.carrying
    ? '운반 중'
    : Math.max(b.pvpUntil ?? 0, b.combatUntil ?? 0, b.detainedUntil ?? 0) > v.now
      ? '전투·이동 제한 중'
      : wait > 0
        ? '다음 휴식 ' + wait + '초'
        : b.hp >= b.maxHp && b.mp >= b.maxMp
          ? 'HP와 MP가 가득 찼습니다.'
          : ''
  return (
    <section className="campPanel relayPanel">
      <h2>{r.name}</h2>
      <small>
        {zones[b.zone]} · 야외 유적 {isPvP(b.zone) && ' · ⚔ 휴식 중에도 PvP 가능'}
      </small>
      {!inRelay(b) ? (
        <button className="gold" onClick={() => walk({ ...r, z: r.z + 1.6 })}>
          유적으로 자동 이동
        </button>
      ) : (
        <>
          {!recovered(b, b.zone) && (
            <button className="gold" onClick={() => send({ type: 'field', op: 'decode', zone: b.zone })}>
              기록 복원 · +{fragmentReward} Cr
            </button>
          )}
          <button disabled={!!unavailable} onClick={() => send({ type: 'field', op: 'rest', zone: b.zone })}>
            {unavailable || '휴식 · HP와 MP 전체 회복'}
          </button>
          <small>전투와 운반을 마친 뒤 모든 유적에서 공통으로 60초에 한 번 쉴 수 있습니다.</small>
        </>
      )}
      <Journal b={b} focus={b.zone} />
    </section>
  )
}
