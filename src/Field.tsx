import { driveTitle } from '../shared/drive'
import { allArchives, archiveTitle } from '../shared/gear'
import { goal, lessons, ranks, titles } from '../shared/journey'
import { useState } from 'react'
import {
  ChevronRight,
  Minus,
  Plus,
  ShieldPlus,
  Disc3,
  Activity,
  Check,
  MapPin,
  Crosshair,
  Timer,
} from 'lucide-react'
import {
  moves,
  growth,
  statPoints,
  respecPrice,
  dyeColors,
  dyes,
  passives,
  passiveText,
  zeroStats,
  attributes,
  danger,
} from '../shared/field'
import { areas, bit } from '../shared/expedition'
import { zones, jobs } from '../shared/catalog'
import type { Cmd, View } from '../shared/protocol'
import { useFresh } from './Window'
import './field.css'
type Props = { view: View; send: (c: Cmd) => void }
const formatTime = (t: number) => Math.max(0, t / 1000).toFixed(1) + '초'
export function Field({ view: v, send, close, supplies }: Props & { close: () => void; supplies?: boolean }) {
  const [tab, select] = useState(supplies ? 2 : 0)
  const fresh = useFresh(v)
  const b = v.me,
    f = b.field ?? {},
    home = !b.zone && f.practice === undefined
  const [points, change] = useState([...(f.stats ?? zeroStats)])
  const rank = f.rank ?? 0,
    hits = f.practiceHits ?? 0,
    lesson = lessons[b.job]
  const left = statPoints(b.level) - points.reduce((sum, x) => sum + x, 0)
  const pass = passives[b.job],
    price = respecPrice(b, points)
  const preview = growth(b, points)
  const adjust = (i: number, n: number) => change(points.map((p, k) => (k === i ? p + n : p)))
  const waiting = (i: number) => {
    const t = v.desk.bosses[i] - v.now
    return t > 0 ? (t > 60000 ? Math.ceil(t / 60000) + '분' : Math.ceil(t / 1000) + '초') : '출현 중'
  }
  return (
    <section className="fieldPanel">
      <div className="fieldTabs">
        {['능력치', '보스 연습', '구조·귀환', '외형'].map((l, i) => (
          <button key={l} aria-pressed={tab === i} onClick={() => select(i)}>
            {l}
          </button>
        ))}
      </div>
      {f.practice !== undefined ? (
        <button
          className="gold"
          onClick={() => {
            send({ type: 'field', op: 'exit' })
            close()
          }}
        >
          보스 연습 끝내기
        </button>
      ) : (
        <>
          {tab === 0 && (
            <>
              <div className="cols two">
                <section>
                  <div className="fieldHead">
                    <strong className={left ? 'pointsLeft' : ''}>
                      {left ? '올릴 수 있는 점수 ' + left + '점' : '점수를 모두 썼습니다'}
                    </strong>
                    <small>5레벨마다 2점을 받습니다</small>
                  </div>
                  {attributes.map(([l, text], i) => (
                    <div className="fieldRow" key={l}>
                      <div>
                        <strong>{l}</strong>
                        <small>{text}</small>
                      </div>
                      <button
                        aria-label={l + ' 빼기'}
                        disabled={!home || !points[i]}
                        onClick={() => adjust(i, -1)}
                      >
                        <Minus />
                      </button>
                      <span className="pips" aria-hidden="true">
                        {Array.from({ length: 10 }, (_, n) => (
                          <i key={n} className={n < points[i] ? 'on' : ''} />
                        ))}
                      </span>
                      <b>{points[i]}</b>
                      <button
                        aria-label={l + ' 더하기'}
                        disabled={!home || !left || points[i] === 10}
                        onClick={() => adjust(i, 1)}
                      >
                        <Plus />
                      </button>
                    </div>
                  ))}
                  <div className="fieldHead preview">
                    <Activity />
                    적용하면 체력 {preview.hp}, 마나 {preview.mp}, 공격력 +
                    {((preview.power - 1) * 100).toFixed(1)}%, 이동 +{((preview.speed - 1) * 100).toFixed(1)}%
                  </div>
                  <div className="fieldHead">
                    <button disabled={!home} onClick={() => change([...zeroStats])}>
                      초기화
                    </button>
                    <button
                      className="gold"
                      disabled={
                        !home || price > b.credits || points.every((n, i) => n === (f.stats?.[i] ?? 0))
                      }
                      onClick={() => send({ type: 'field', op: 'stats', stats: points })}
                    >
                      {!home ? '중앙홀에서 적용' : '적용 · ' + (price ? price + ' Cr' : '무료')}
                    </button>
                  </div>
                  <small>
                    Lv.20까지 무료로 재분배할 수 있습니다. 이후 이미 쓴 점수를 회수할 때 500 Cr이 듭니다.
                  </small>
                </section>
                <section>
                  <section className="jobTrack">
                    <strong>
                      {lesson[0]} · 직업 숙련 {rank}/5
                    </strong>
                    <small>{lesson[2]} · 2단계부터 단계당 공격 위력 +3%</small>
                    {rank < 5 ? (
                      <>
                        <p>
                          Lv.{ranks[rank]} · 필드 및 던전에서 {lesson[1]}　{hits}/{goal(rank)}
                        </p>
                        <progress value={hits} max={goal(rank)} />
                        {hits >= goal(rank) && (
                          <button
                            className="fieldBtn"
                            disabled={!home || b.level < ranks[rank]}
                            onClick={() => send({ type: 'field', op: 'graduate' })}
                          >
                            중앙홀에서 {rank + 1}단계 승급
                          </button>
                        )}
                        <small>10 · 20 · 30 · 40 · 50레벨 도전　최종 칭호 「{titles[b.job]}」</small>
                      </>
                    ) : (
                      <b>「{titles[b.job]}」 달성</b>
                    )}
                  </section>
                  <h3>항상 적용되는 직업 능력</h3>
                  {[7, 30].map((level, i) => (
                    <div key={level} className="fieldHead">
                      <strong>
                        {pass[i]}　{b.level >= level ? '적용 중' : 'Lv.' + level}
                      </strong>
                      <small>{passiveText[pass[i + 2]]}</small>
                    </div>
                  ))}
                  <button
                    className="fieldBtn"
                    disabled={!home || b.level < 10}
                    onClick={() => send({ type: 'field', op: 'mentor' })}
                  >
                    낮은 레벨 동료 돕기 {f.mentor ? '끄기' : '켜기'} (인장 {f.seals ?? 0}개)
                  </button>
                  <small>
                    8레벨 이상 낮은 파티원과 함께 저레벨 몬스터를 사냥하면 위력을 낮추고 인장을 받습니다. 인장
                    10개로 선배 칭호를 엽니다.
                  </small>
                </section>
              </div>
            </>
          )}
          {tab === 1 && (
            <>
              <p>
                혼자 보스의 공격을 피하는 연습을 합니다. 쓰러져도 잃는 것이 없고, 끝나면 체력과 마나가
                돌아옵니다.
              </p>
              <div className="cardGrid">
                {areas.map((area, i) => (
                  <div key={area.name} className="fieldRow fieldBoss">
                    <div>
                      <strong>{area.boss}</strong>　<small className="inline">{area.name}</small>
                      <small>
                        {moves[i][1]} · {moves[i][2]}
                      </small>
                      <small>
                        필드 {waiting(i)}　던전 {waiting(i + 8)}
                      </small>
                      {!!f.best?.[i] && <strong>최단 {formatTime(f.best[i])}</strong>}
                    </div>
                    <button
                      disabled={!home || v.desk.duel?.active}
                      onClick={() => {
                        send({ type: 'field', op: 'practice', index: i })
                        close()
                      }}
                    >
                      연습
                      <ChevronRight />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
          {tab === 2 && (
            <div className="cols three supplies">
              <section>
                <h3>
                  <ShieldPlus />
                  구조 키트 · {f.kits ?? 1}개
                </h3>
                <p>
                  쓰러진 동료에게 3m 안으로 다가가 이름을 누르세요. 5초 동안 구조하면 동료가 체력 25%로
                  일어나고 8초간 보호받습니다. 이동하거나 맞으면 취소됩니다.
                </p>
                <button
                  className="fieldBtn"
                  disabled={!home || b.credits < 45 || (f.kits ?? 1) >= 99}
                  onClick={() => send({ type: 'field', op: 'kit' })}
                >
                  중앙홀에서 키트 구매 · 45 Cr
                </button>
              </section>
              <section>
                <h3>
                  <Disc3 />
                  귀환 디스크 · {f.disks ?? 1}개
                </h3>
                <p>
                  전투 중에도 4초 동안 피격 없이 집중하면 중앙홀로 귀환합니다. 수송 중에는 사용할 수 없습니다.
                </p>
                {home ? (
                  <button
                    className="fieldBtn"
                    disabled={b.credits < 60 || (f.disks ?? 1) >= 99}
                    onClick={() => send({ type: 'field', op: 'disk' })}
                  >
                    디스크 구매 · 60 Cr
                  </button>
                ) : (
                  <button
                    className="gold"
                    disabled={b.zone === 17 || b.carrying || !(f.disks ?? 1)}
                    onClick={() => {
                      send({ type: 'field', op: 'return' })
                      close()
                    }}
                  >
                    귀환 디스크 사용
                  </button>
                )}
              </section>
              <section>
                <h3>
                  <MapPin />
                  다시 일어날 곳 · {zones[f.terminal ?? 0]}
                </h3>
                <p>
                  사냥터에서 등록해 두면 쓰러졌을 때 그 지역 입구에서 다시 시작합니다. PvP 이동 제한 중에는
                  사용할 수 없습니다.
                </p>
                <button
                  className="fieldBtn"
                  disabled={!b.zone || b.zone >= 17 || (b.pvpUntil ?? 0) > v.now || f.terminal === b.zone}
                  onClick={() => send({ type: 'field', op: 'terminal' })}
                >
                  {home ? '필드나 던전에서 등록' : zones[b.zone] + ' 입구 등록'}
                </button>
              </section>
            </div>
          )}
          {tab === 3 && (
            <div className="cols two">
              <section>
                <h3>망토 색</h3>
                <small>중앙홀에서 색상을 선택하면 바로 바뀝니다.</small>
                <div className="dyeGrid">
                  {dyes.map((l, i) => (
                    <button
                      key={l}
                      aria-pressed={b.dye === i}
                      disabled={!home}
                      onClick={() => send({ type: 'field', op: 'dye', index: i })}
                    >
                      <i style={{ backgroundColor: '#' + dyeColors[i].toString(16).padStart(6, '0') }} />
                      {l}
                      {b.dye === i && <Check />}
                    </button>
                  ))}
                </div>
              </section>
              <section>
                <h3>이름 옆에 붙는 칭호</h3>
                <div className="fieldBadges">
                  {[
                    '칭호 숨기기',
                    ...areas.map((a) => a.title),
                    '야간 선배',
                    titles[b.job],
                    archiveTitle,
                    driveTitle,
                  ].map((l, i) => {
                    const owned =
                      i === 12
                        ? !!b.drive?.clears
                        : i === 11
                          ? allArchives(b.gear)
                          : i === 10
                            ? rank === 5
                            : !i || (i === 9 ? (f.seals ?? 0) >= 10 : bit(b.quests?.bosses, i - 1))
                    return (
                      <button
                        key={l}
                        aria-pressed={b.badge === l || (!i && !b.badge)}
                        disabled={!owned}
                        onClick={() => send({ type: 'field', op: 'badge', index: i })}
                      >
                        {l}
                        {!owned && (
                          <small>
                            {i === 12
                              ? '영번 드라이브 복구'
                              : i === 11
                                ? '복구 일지 8편'
                                : i === 10
                                  ? '직업 숙련 5단계'
                                  : i === 9
                                    ? '선배 인장 10개'
                                    : areas[i - 1].boss + ' 격파'}
                          </small>
                        )}
                      </button>
                    )
                  })}
                </div>
              </section>
            </div>
          )}
        </>
      )}
      {fresh && <div className="fieldFeed">{fresh}</div>}
    </section>
  )
}
export function PartyTrial({ view: v, send }: Props) {
  const n = v.desk.trial.length
  if (n)
    return (
      <div className="fieldCoop">
        파티 재판 · {n}명 공동 조사
        <button onClick={() => send({ type: 'field', op: 'leaveTrial' })}>공동 조사 해제</button>
      </div>
    )
  if (!v.social.party || (v.me.trial && v.me.trial.stage !== 'closed')) return null
  return (
    <div className="fieldCoop">
      파티원 모두 전시 8점을 마치고 중앙홀에 모이세요.
      <button onClick={() => send({ type: 'field', op: 'groupTrial' })}>파티 재판 시작</button>
    </div>
  )
}
export function FieldHUD({ view: v, send }: Props) {
  const b = v.me,
    c = b.field?.channel,
    h = v.mobs.find((m) => m.hazard)?.hazard,
    d = v.desk.duel
  const [ignored, ignore] = useState(0)
  if (c)
    return (
      <div className="fieldHUD glass">
        <Timer />
        {c.op === 'return' ? '귀환' : '구조'} 중 · {formatTime(c.until - v.now)}
        <button onClick={() => send({ type: 'field', op: 'cancel' })}>취소</button>
      </div>
    )
  if ((b.shieldUntil ?? 0) > v.now)
    return <div className="fieldHUD glass">부활 보호 · 이동만 가능 {formatTime(b.shieldUntil! - v.now)}</div>
  if (h && h.until > v.now)
    return (
      <div className={'fieldHUD fieldAlert glass ' + (danger(h, b) ? 'hit' : 'safe')}>
        <b>
          {h.name} · {formatTime(h.until - v.now)}
        </b>
        {danger(h, b) ? h.tip : '안전한 위치입니다'}
      </div>
    )
  if (d && d.until !== ignored)
    return (
      <div className="fieldHUD glass">
        {d.name} · 결투 {Math.ceil((d.until - v.now) / 1000)}초
        {d.active ? (
          <button onClick={() => send({ type: 'attack', id: d.id, pvp: true })}>
            <Crosshair />
            공격
          </button>
        ) : (
          <>
            <button onClick={() => send({ type: 'field', op: 'acceptDuel', id: d.id })}>수락</button>
            <button onClick={() => ignore(d.until)}>거절</button>
          </>
        )}
      </div>
    )
  return null
}
