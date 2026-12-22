import { useState, useEffect } from 'react'
import { zones } from '../shared/catalog'
import { areas, hasExhibit } from '../shared/expedition'
import { crests, flags, worksCost, type CommunityAction } from '../shared/community'
import type { View, Cmd } from '../shared/protocol'
type Props = { view: View; send: (cmd: Cmd) => void; close: () => void }
const seconds = (end: number, now: number) => Math.max(0, Math.ceil((end - now) / 1000))
const clock = (n: number) => Math.floor(n / 60) + '분 ' + (n % 60) + '초'
const treaty = { war: '길드전', raid: '원정대', alliance: '동맹' }
const admin = (v: View) =>
  ['leader', 'officer'].includes(v.social.guild?.members.find((m) => m.id === v.me.id)?.role ?? '')
const captain = (v: View) => v.social.party?.members.some((m) => m.id === v.me.id && m.role === 'leader')
const sendTo = (send: Props['send']) => (cmd: CommunityAction) =>
  send({ type: 'social', op: 'community', ...cmd })

export function CommunityHUD({ view: v }: { view: View }) {
  const { mark, war, featured } = v.social.community
  const { zone } = v.me
  useEffect(() => {
    if (mark) void import('./visual').then((a) => a.chime(820))
  }, [mark?.until])
  const active = war && war.starts <= v.now && war.ends > v.now && (zone === 3 || zone === 4)
  if (!mark && !active && !(featured && zone === 0)) return null
  return (
    <div className="comHUD glass">
      {mark && (
        <div>
          ⚑ {mark.by} · {zones[mark.zone]} {Math.round(mark.x)}, {Math.round(mark.z)} ·{' '}
          {seconds(mark.until, v.now)}초
        </div>
      )}
      {active && (
        <div>
          길드전 · {war.scores.join(' 대 ')} · {clock(seconds(war.ends, v.now))}
        </div>
      )}
      {featured && zone === 0 && <div>우수 회관 · {featured.name}　G</div>}
    </div>
  )
}
export function Responses({ view, send }: Props) {
  const post = sendTo(send)
  return (
    <>
      {view.social.community.requests.map((r) => (
        <div className="socInvite" key={r.id}>
          <div>
            {r.from} · {treaty[r.kind]} 제안
            <small>
              {seconds(r.expires, view.now)}초 남음{r.kind === 'war' ? ' · 수락 15분 뒤 전투' : ''}
            </small>
          </div>
          {(r.kind === 'raid' ? captain(view) : admin(view)) && (
            <>
              <button onClick={() => post({ action: 'yes', id: r.id })}>수락</button>
              <button onClick={() => post({ action: 'no', id: r.id })}>거절</button>
            </>
          )}
        </div>
      ))}
    </>
  )
}
function CommandLine({ label, submit }: { label: string; submit: (text: string) => void }) {
  const [line, set] = useState('')
  return (
    <form
      className="socRow"
      onSubmit={(e) => {
        e.preventDefault()
        if (line.trim()) submit(line.trim())
        set('')
      }}
    >
      <input
        maxLength={100}
        value={line}
        aria-label={label}
        placeholder={label}
        onChange={(e) => set(e.target.value)}
      />
      <button disabled={!line.trim()}>전송</button>
    </form>
  )
}
export function Raid({ view: v, send, close }: Props) {
  const { party, community: c } = v.social
  if (!party) return null
  const post = sendTo(send)
  return (
    <section className="comSection">
      <h3>파티 지휘 · {c.rotate ? '순번 분배' : '기본 분배'}</h3>
      {captain(v) && (
        <div className="comButtons">
          <button onClick={() => post({ action: 'mark' })}>여기 집결 · 30초</button>
          <button onClick={() => post({ action: 'rotate' })}>
            {c.rotate ? '기본 분배로' : '순번 분배로'}
          </button>
        </div>
      )}
      <small>
        순번 분배는 전투에 참여한 파티원에게 일반 전리품을 차례로 줍니다. 필드에서 3m 안의 동료는 키트 1개로
        5초간 구조할 수 있습니다.
      </small>
      {party.members
        .filter(
          (m) =>
            m.id !== v.me.id &&
            m.online &&
            m.hp === 0 &&
            m.zone === v.me.zone &&
            m.zone !== 0 &&
            m.zone !== 17,
        )
        .map((m) => (
          <button
            key={m.id}
            onClick={() => {
              send({ type: 'field', op: 'rescue', id: m.id })
              close()
            }}
          >
            {m.name} 구조
          </button>
        ))}
      <h3>원정대 · 파티 {c.raid?.length ?? 1} / 4</h3>
      {c.raid ? (
        <>
          <div className="socMine">{c.raid.map((r) => r.name).join(' · ')}</div>
          <div className="socHistory">
            {v.messages
              .filter((m) => m.startsWith('[원정대]'))
              .slice(-3)
              .map((s, i) => (
                <div key={i}>{s}</div>
              ))}
          </div>
          <CommandLine label="원정대 채팅" submit={(text) => post({ action: 'command', text })} />
          {captain(v) && <button onClick={() => post({ action: 'detach' })}>우리 파티 원정대 이탈</button>}
        </>
      ) : (
        <small>
          다른 파티의 플레이어 이름으로 합류를 제안하세요. 집결 표식과 지휘 신호가 전 파티에 전해집니다.
        </small>
      )}
      {captain(v) && (c.raid?.length ?? 1) < 4 && (
        <CommandLine label="다른 파티 플레이어 이름" submit={(name) => post({ action: 'raid', name })} />
      )}
    </section>
  )
}
export function Diplomacy({ view: v, send, close }: Props) {
  const { community: c, guild } = v.social
  const { war: w } = c
  const post = sendTo(send)
  const [chosen, set] = useState('')
  const selected = c.halls.find((h) => h.id === chosen)
  return (
    <section className="comSection">
      <h3>동맹과 길드전</h3>
      {!guild && <p>길드에 가입하면 동맹과 길드전에 참여할 수 있습니다.</p>}
      {c.alliance && (
        <>
          <div className="socMine">동맹 · {c.alliance.name}</div>
          <small>동맹 길드끼리 수송을 조율하세요. 동맹이 맺은 전쟁에 자동으로 참전하지 않습니다.</small>
          <div className="socHistory">
            {v.messages
              .filter((m) => m.startsWith('[동맹]'))
              .slice(-3)
              .map((s, i) => (
                <div key={i}>{s}</div>
              ))}
          </div>
          <CommandLine label="외교 채팅" submit={(text) => post({ action: 'diplomacy', text })} />
          {admin(v) && <button onClick={() => post({ action: 'break' })}>동맹 해제</button>}
        </>
      )}
      {admin(v) && (
        <div className="comSelection">
          <select aria-label="외교 대상 길드" value={chosen} onChange={(e) => set(e.target.value)}>
            <option value="">상대 길드를 선택하세요</option>
            {c.halls
              .filter((h) => h.id !== guild?.id)
              .map((h) => (
                <option key={h.id} value={h.id}>
                  {crests[h.crest ?? 0]} {h.name}
                </option>
              ))}
          </select>
          {selected && (
            <div className="comButtons">
              <button disabled={!!c.alliance} onClick={() => post({ action: 'alliance', id: chosen })}>
                동맹 제안
              </button>
              <button
                disabled={!!w || chosen === c.alliance?.id}
                onClick={() => post({ action: 'war', id: chosen })}
              >
                선전포고 제안
              </button>
            </div>
          )}
        </div>
      )}
      <p>
        길드장과 부관이 제안합니다. 선전포고 시 양쪽 명단을 고정합니다. 수락 15분 뒤부터 60분간 사슬 늪과 공명
        회랑에서 양측의 전투는 범죄로 처리되지 않습니다.
      </p>
      {w && (
        <>
          <div className="socTitle">
            <b>{w.teams.map((t) => t.name).join(' · ')}</b>
            <span>
              {w.starts > v.now ? '준비 ' : '남은 시간 '}
              {clock(seconds(w.starts > v.now ? w.starts : w.ends, v.now))}
            </span>
          </div>
          <div className="comWar">
            {w.scores[0]}　대　{w.scores[1]}
          </div>
          {flags.map((f, i) => (
            <div className="socEntry" key={i}>
              <div>
                {zones[f.zone]} · {['서부', '동부', '중앙'][i]}
                <small>
                  　{w.teams[w.points[i]]?.name ?? '중립'}{' '}
                  {w.progress[i] ? Math.abs(w.progress[i]) + '/5' : ''}
                </small>
              </div>
              <button
                disabled={v.me.zone !== f.zone}
                onClick={() => {
                  send({ type: 'move', x: f.x, z: f.z })
                  close()
                }}
              >
                이동
              </button>
            </div>
          ))}
        </>
      )}
      <small>
        세 신호기 중 하나의 3m 안에서 5초간 우세하면 차지합니다. 10초마다 소유한 신호기당 1점을 얻습니다.
      </small>
      <h3>전쟁 기록</h3>
      {c.results.length ? (
        c.results.map((line, i) => (
          <div key={i} className="socEntry">
            {line}
          </div>
        ))
      ) : (
        <small>아직 끝난 길드전이 없습니다.</small>
      )}
    </section>
  )
}
export function GuildHall({ view: v, send }: Props) {
  const c = v.social.community,
    g = v.social.guild
  const own = c.halls.find((h) => h.id === g?.id)
  const post = sendTo(send),
    tour = c.tour
  const remaining = tour ? seconds(tour.until, v.now) : 0
  const item =
    tour?.exhibits[
      Math.min(tour.exhibits.length - 1, Math.floor(((180 - remaining) * tour.exhibits.length) / 180))
    ]
  const [confirm, ask] = useState(false)
  return (
    <section className="comSection">
      {c.featured && <div className="socCrown">⚑ 이번 주 우수 회관 · {c.featured.name}</div>}
      {tour && item !== undefined && (
        <>
          <h3>
            {crests[tour.crest ?? 0]} {tour.name} 회관 · {clock(remaining)}
          </h3>
          <article className="comTour">
            <small>
              {areas[item].path}　{areas[item].name}
            </small>
            <h3>{areas[item].exhibit}</h3>
            <p>{areas[item].story}</p>
            <progress value={180 - remaining} max={180} />
            <small>{tour.exhibits.map((i) => areas[i].exhibit).join(' · ')}</small>
          </article>
          {tour.id !== g?.id && (
            <button disabled={c.liked} onClick={() => post({ action: 'like', id: tour.id })}>
              {c.liked ? '이번 주 추천 완료' : '이 회관 추천'}
            </button>
          )}
        </>
      )}
      <h3>공개 전시 · 3분 관람</h3>
      <small>
        계정당 매주 한 번 다른 회관을 추천하세요. 가장 많은 추천을 받은 길드의 깃발이 다음 주 중앙홀에
        걸립니다.
      </small>
      {c.halls.some((h) => h.exhibits.length) ? (
        c.halls
          .filter((h) => h.exhibits.length)
          .map((h) => (
            <div className="socEntry" key={h.id}>
              <div>
                {crests[h.crest ?? 0]} {h.name}
                <small>
                  　추천 {h.likes} · 전시 {h.exhibits.length}점
                </small>
              </div>
              <button onClick={() => post({ action: 'tour', id: h.id })}>관람</button>
            </div>
          ))
      ) : (
        <p>아직 공개된 전시가 없습니다.</p>
      )}
      {own && admin(v) && (
        <>
          <h3>길드 문장</h3>
          <div className="comButtons">
            {crests.map((crest, index) => (
              <button
                key={crest}
                aria-pressed={(own.crest ?? 0) === index}
                onClick={() => post({ action: 'crest', index })}
              >
                {crest}
              </button>
            ))}
          </div>
          <h3>우리 회관 · 복제본 {own.exhibits.length}/3</h3>
          <div className="comButtons">
            {areas.map((a, index) => (
              <button
                key={index}
                aria-pressed={own.exhibits.includes(index)}
                disabled={
                  !own.exhibits.includes(index) && (!hasExhibit(v.me, index) || own.exhibits.length >= 3)
                }
                onClick={() => post({ action: 'display', index })}
              >
                {own.exhibits.includes(index) ? '− ' : '＋ '}
                {a.exhibit}
              </button>
            ))}
          </div>
          <small>개인 전시실에서 등록한 유물의 복제본을 골라 순서대로 배치합니다.</small>
          {g?.members.find((m) => m.id === v.me.id)?.role === 'leader' && (
            <>
              <h3>길드 해산</h3>
              <small>예고 후 72시간이 지나면 해산합니다. 금고가 비어 있고 전원이 성채를 떠나야 합니다.</small>
              {c.disbandAt ? (
                <button onClick={() => post({ action: 'cancelDisband' })}>
                  해산 예고 취소 · {Math.ceil(seconds(c.disbandAt, v.now) / 3600)}시간 남음
                </button>
              ) : confirm ? (
                <div className="comButtons">
                  <button
                    onClick={() => {
                      post({ action: 'disband' })
                      ask(false)
                    }}
                  >
                    해산 예고 확정
                  </button>
                  <button onClick={() => ask(false)}>취소</button>
                </div>
              ) : (
                <button onClick={() => ask(true)}>72시간 해산 예고</button>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
export function PublicPanel({ view: v, send, close }: Props) {
  const { guild, community: c, siege, publicWorks: w } = v.social
  const f = siege.formal,
    post = sendTo(send)
  return (
    <section className="comSection">
      {f && (
        <>
          {f.mercenary && <div className="socCrown">최강맥둥이 용병단이 성문을 지킵니다.</div>}
          <small>
            북쪽 보급소 (0, −12) · 1분마다 체력과 마력 25% 회복{' '}
            {f.supplyAt ? seconds(f.supplyAt, v.now) + '초 남음' : ''}
          </small>
          <p>서쪽 배수로는 양방향입니다. 동쪽 낙하로는 성 안에서 바깥으로만 나갈 수 있습니다.</p>
          {v.me.zone === 17 && (
            <div className="comButtons">
              <button
                onClick={() => {
                  send({ type: 'move', x: -16, z: -6 })
                  close()
                }}
              >
                배수로 입구
              </button>
              <button
                onClick={() => {
                  send({ type: 'move', x: 16, z: -9 })
                  close()
                }}
              >
                낙하로 안쪽
              </button>
              {f.role === 'active' && ['record', 'towers'].includes(f.stage) && (
                <button
                  disabled={!siege.points.some((p, i) => i !== 1 && p.owner === f.side)}
                  onClick={() => post({ action: 'forward' })}
                >
                  {f.forward?.length ? '기본 부활로' : '기록탑 확보 중 전진 부활'}
                </button>
              )}
            </div>
          )}
        </>
      )}
      <h3>도전권 순위 · 이번 주</h3>
      <small>
        수송 완료, 신호기 점령, 복원 기증 순으로 표시합니다. 항목별 계정당 주 3회까지 집계하며 순위 점수를
        합산합니다.
      </small>
      {c.ranking.length ? (
        c.ranking.slice(0, 8).map((r, i) => (
          <div key={r.id} className={'socEntry ' + (r.id === guild?.id ? 'socMine' : '')}>
            <b>
              {i + 1}. {r.name}
            </b>
            <span>
              {r.totals.join(' / ')}　{r.score}점
            </span>
          </div>
        ))
      ) : (
        <p>이번 주 첫 공헌을 기다립니다.</p>
      )}
      <div className="socTitle">
        <b>공공 수선 기금</b>
        <span>{w.balance.toLocaleString('ko-KR')} 크레딧</span>
      </div>
      <small>
        위탁 판매액의 1%를 기존 수수료에서 적립합니다. 성주 길드의 임원이 사업을 시작합니다. 중립일 때는 매일
        20시 기금이 충분하면 자동 시작합니다.
      </small>
      {w.freeUntil > v.now && <div className="socMine">무료 수리 · {clock(seconds(w.freeUntil, v.now))}</div>}
      {w.litUntil > v.now && (
        <div className="socMine">늪 다리 조명 · {clock(seconds(w.litUntil, v.now))}</div>
      )}
      {guild && admin(v) && siege.holder?.id === guild.id && (
        <div className="comButtons">
          <button
            disabled={w.freeUntil > v.now || w.balance < worksCost.repair}
            onClick={() => post({ action: 'repair' })}
          >
            무료 수리 30분 · 100
          </button>
          <button
            disabled={w.litUntil > v.now || w.balance < worksCost.light}
            onClick={() => post({ action: 'light' })}
          >
            다리 조명 24시간 · 50
          </button>
        </div>
      )}
      {w.log.map((l, i) => (
        <div key={i} className="socEntry">
          {l}
        </div>
      ))}
    </section>
  )
}
