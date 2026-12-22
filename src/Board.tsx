import { useEffect, useRef, useState } from 'react'
import {
  Ban,
  Check,
  CircleAlert,
  Clock3,
  Cross,
  Flag,
  MapPin,
  MessageCircle,
  Send,
  Swords,
  UserPlus,
  Users,
} from 'lucide-react'
import { channels, reasons, validField } from '../shared/field'
import { jobs, zones } from '../shared/catalog'
import { distance } from '../shared/physics'
import type { Cmd, Entity, View } from '../shared/protocol'
import './board.css'

type Props = { view: View; send: (cmd: Cmd) => void; close: () => void }
type PeerProps = Props & { ally: Entity }
const seconds = (end: number, now: number) => Math.max(0, Math.ceil((end - now) / 1000))
const clock = (n: number) => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
const muted = (v: View) => Math.ceil(seconds(v.desk.muted, v.now) / 60)
const outgoing = (v: View) =>
  v.me.shieldUntil && v.me.shieldUntil > v.now
    ? '부활 보호가 끝나면 이용할 수 있습니다.'
    : muted(v)
      ? '채팅 제한이 ' + muted(v) + '분 뒤 끝납니다.'
      : ''
function Notice({ view: v }: { view: View }) {
  const last = v.messages.at(-1)
  return (
    <div className="boardNotice" role="status">
      {outgoing(v) || (last && !last.includes(' › ') ? last : '')}
    </div>
  )
}

function Speak({
  view: v,
  send,
  recipient,
}: {
  view: View
  send: Props['send']
  recipient?: Pick<Entity, 'id' | 'name'>
}) {
  const [channel, choose] = useState(0)
  const [input, write] = useState('')
  const [last, sent] = useState(0)
  const text = input.trim()
  const blocked = !!recipient && v.me.field?.blocked?.includes(recipient.id)
  const cmd = recipient
    ? ({ type: 'field', op: 'whisper', id: recipient.id, text } as const)
    : ({ type: 'field', op: 'say', index: channel, text } as const)
  const valid = !outgoing(v) && !blocked && last <= v.now && validField(cmd)
  const lines = v.messages
    .filter((line) =>
      recipient
        ? line.startsWith('[귓속말] ' + recipient.name + ' → ' + v.me.name + ' › ') ||
          line.startsWith('[귓속말] ' + v.me.name + ' → ' + recipient.name + ' › ')
        : line.startsWith('[' + channels[channel] + '] '),
    )
    .slice(recipient ? -3 : -8)
  const title = recipient ? recipient.name + ' 님에게 귓속말' : channels[channel] + ' 채팅'
  return (
    <section className="boardSpeak">
      {!recipient && (
        <>
          <div className="boardChoices">
            {channels.map((c, i) => (
              <button aria-pressed={i === channel} key={c} onClick={() => choose(i)}>
                {c}
              </button>
            ))}
          </div>
          <small>
            {channel === 0
              ? zones[v.me.zone] + '에 있는 수장원에게만 보입니다.'
              : '모든 지역의 수장원에게 보입니다.'}
          </small>
        </>
      )}
      {(lines.length > 0 || !recipient) && (
        <div className="boardLines">
          {lines.length ? (
            lines.map((s, i) => <div key={i}>{s.slice(s.indexOf(']') + 2)}</div>)
          ) : (
            <span>최근 {channels[channel]} 메시지가 없습니다.</span>
          )}
        </div>
      )}
      <form
        className="boardInput"
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) return
          send(cmd)
          write('')
          sent(v.now + 750)
        }}
      >
        <input
          autoComplete="off"
          aria-label={title}
          placeholder={blocked ? '차단을 해제하면 귓속말을 보낼 수 있습니다.' : title}
          maxLength={90}
          disabled={!!blocked || !!outgoing(v)}
          value={input}
          onChange={(e) => write(e.target.value)}
        />
        <button className="boardSolid" disabled={!valid} aria-label={title + ' 전송'}>
          <Send />
          전송
        </button>
      </form>
    </section>
  )
}

function Rescue({ view: v, send, close, ally }: PeerProps) {
  const [walking, start] = useState(false)
  const requested = useRef(false)
  const sentAt = useRef(0)
  const d = distance(v.me, ally),
    far = d > 3
  const kits = v.me.field?.kits ?? 1
  const until = ally.downUntil ?? 0
  const error =
    until <= v.now + 5000
      ? '구조에 필요한 5초가 남지 않았습니다.'
      : v.me.carrying
        ? '운반을 먼저 마쳐 주세요.'
        : !kits
          ? '중앙홀 훈련실에서 구조 키트를 구입하세요.'
          : (v.me.detainedUntil ?? 0) > v.now
            ? '이동 제한 중에는 구조할 수 없습니다.'
            : (v.me.shieldUntil ?? 0) > v.now
              ? '부활 보호 중에는 구조할 수 없습니다.'
              : ''
  const arrive = () => {
    if (requested.current || error) return
    requested.current = true
    send({ type: 'field', op: 'rescue', id: ally.id })
    close()
  }
  useEffect(() => {
    if (!walking) return
    if (error) {
      send({ type: 'stop' })
      start(false)
      return
    }
    if (!far) {
      arrive()
      return
    }
    const intent = v.me.intent
    if (v.now > sentAt.current + 750 && (!intent || intent.type !== 'move' || distance(intent, ally) > 0.1))
      start(false)
  }, [v.now, walking])
  return (
    <section className="boardAid">
      <div>
        <Cross />
        구조 가능 {seconds(until, v.now)}초 · 키트 {kits}개
      </div>
      <small>
        {error || '3m 안에서 5초간 구조합니다. 피격이나 이동으로 중단되며 완료 시 키트 1개를 사용합니다.'}
      </small>
      <button
        disabled={!!error}
        onClick={() => {
          if (walking) {
            start(false)
            send({ type: 'stop' })
            return
          }
          if (!far) return arrive()
          sentAt.current = v.now
          send({ type: 'stop' })
          send({ type: 'move', x: ally.x, z: ally.z })
          start(true)
        }}
      >
        {walking ? '접근 중 · 취소' : far ? '다가가서 구조하기' : '구조 시작'}
      </button>
    </section>
  )
}

export function PeerActions(props: PeerProps) {
  return <PeerControls key={props.ally.id} {...props} />
}
function PeerControls(props: PeerProps) {
  const { view: v, send, close, ally } = props
  const id = ally.id,
    blocked = v.me.field?.blocked?.includes(id)
  const [mode, set] = useState<'whisper' | 'report' | 'duel' | ''>('')
  const [reason, choose] = useState(0)
  const [reported, stamp] = useState(0)
  const [proposed, wait] = useState(0)
  const party = v.social.party,
    duel = v.desk.duel
  const canInvite =
    !party || (party.members.length < 5 && party.members.some((m) => m.id === v.me.id && m.role === 'leader'))
  const together = party?.members.some((m) => m.id === id)
  const toggle = (op: typeof mode) => set((old) => (old === op ? '' : op))
  return (
    <section className="boardPeer">
      {ally.hp === 0 && v.me.zone > 0 && v.me.zone !== 17 && <Rescue {...props} />}
      <div className="boardActions">
        <button disabled={!!blocked} onClick={() => toggle('whisper')} aria-pressed={mode === 'whisper'}>
          <MessageCircle />
          귓속말
        </button>
        {!together && canInvite && (
          <button
            disabled={!!blocked}
            onClick={() => send({ type: 'social', op: 'invite', group: 'party', name: ally.name })}
          >
            <UserPlus />
            파티 초대
          </button>
        )}
        {v.me.zone === 0 &&
          ally.hp > 0 &&
          !blocked &&
          (!duel?.active ? (
            <button aria-pressed={mode === 'duel'} disabled={proposed > v.now} onClick={() => toggle('duel')}>
              <Swords />
              {proposed > v.now ? '응답 대기' : '결투 제안'}
            </button>
          ) : (
            duel.id === id && (
              <button
                onClick={() => {
                  send({ type: 'attack', id, pvp: true })
                  close()
                }}
              >
                <Swords />
                결투 공격
              </button>
            )
          ))}
        <button
          onClick={() => {
            send({ type: 'field', op: 'block', id })
            set('')
          }}
        >
          {blocked ? <Check /> : <Ban />}
          {blocked ? '차단 해제' : '차단'}
        </button>
        <button aria-pressed={mode === 'report'} onClick={() => toggle('report')}>
          <CircleAlert />
          신고
        </button>
      </div>
      {mode === 'whisper' && <Speak view={v} send={send} recipient={ally} />}
      {mode === 'duel' && (
        <div className="boardInset">
          <b>중앙홀 모의 결투</b>
          <small>
            30초 안에 상대가 수락하면 최대 90초 동안 대결합니다. 먼저 쓰러지면 끝나며 사망 손실은 없습니다.
          </small>
          <button
            className="boardSolid"
            onClick={() => {
              send({ type: 'field', op: 'duel', id })
              wait(v.now + 30000)
              set('')
            }}
          >
            결투 요청 보내기
          </button>
        </div>
      )}
      {mode === 'report' && (
        <div className="boardInset">
          <label>
            신고 사유
            <select value={reason} onChange={(e) => choose(Number(e.target.value))}>
              {reasons.map((r, i) => (
                <option key={r} value={i}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <small>최근 60초간 관련된 기록이 첨부됩니다. 같은 대상은 1분에 한 번 신고할 수 있습니다.</small>
          <button
            disabled={reported > v.now}
            onClick={() => {
              send({ type: 'field', op: 'report', id, index: reason })
              stamp(v.now + 60000)
              set('')
            }}
          >
            {reported > v.now ? '재신고까지 ' + seconds(reported, v.now) + '초' : ally.name + ' 님 신고 접수'}
          </button>
        </div>
      )}
      <Notice view={v} />
    </section>
  )
}

const departures = ['즉시 출발', '5분 뒤 출발', '10분 뒤 출발']
const loot = ['기본 분배', '순번 분배']
const combat = ['사냥만', 'PvP 가능']
function Recruitment({ view: v, send }: Props) {
  const own = v.desk.posts.find((p) => p.id === v.me.id)
  const [zone, destination] = useState(own?.zone ?? v.me.zone)
  const [when, depart] = useState(0)
  const [rule, share] = useState(v.social.community.rotate ? 1 : 0)
  const [pvp, risk] = useState(0)
  const [text, write] = useState('')
  const [editor, edit] = useState(false)
  const [reply, whisper] = useState('')
  const [wait, delay] = useState(0)
  const [submitted, stamp] = useState(0)
  const [filter, filterBy] = useState(-1)
  const posts = v.desk.posts.filter((p) => filter === -1 || p.zone === filter || p.id === v.me.id)
  const header = [departures[when], loot[rule], combat[pvp]].join(' · ')
  const cmd = {
    type: 'field',
    op: 'post',
    index: zone,
    text: [header, text.trim()].filter(Boolean).join(' | '),
  } as const
  const length = cmd.text.length
  const busy = wait > v.now || !!outgoing(v)
  const toggle = () => {
    if (!editor && own) {
      destination(own.zone)
      const [meta, ...note] = own.text.split(' | ')
      const [time, dist, battle] = meta.split(' · ')
      if (departures.includes(time)) {
        depart(departures.indexOf(time))
        share(Math.max(0, loot.indexOf(dist)))
        risk(Math.max(0, combat.indexOf(battle)))
        write(note.join(' | '))
      } else write(own.text)
    }
    edit(!editor)
  }
  useEffect(() => {
    if (submitted && own && own.until >= submitted + 899000) {
      edit(false)
      stamp(0)
    }
  }, [own?.until, submitted])
  return (
    <>
      <div className="boardRow">
        <select aria-label="모집 목적지 필터" value={filter} onChange={(e) => filterBy(+e.target.value)}>
          <option value={-1}>전체 목적지</option>
          {zones.map((name, i) => (
            <option key={i} value={i}>
              {name}
            </option>
          ))}
        </select>
        <button className="boardSolid" onClick={toggle}>
          <Flag />
          {editor ? '닫기' : own ? '모집 글 수정' : '모집 글 작성'}
        </button>
      </div>
      {editor && (
        <form
          className="boardInset"
          onSubmit={(e) => {
            e.preventDefault()
            if (busy || !validField(cmd)) return
            stamp(v.now)
            send(cmd)
            delay(v.now + 750)
          }}
        >
          <div className="boardGrid">
            <label>
              목적지
              <select value={zone} onChange={(e) => destination(+e.target.value)}>
                {zones.map((name, i) => (
                  <option key={i} value={i}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {(
              [
                [departures, when, depart, '출발'],
                [loot, rule, share, '전리품'],
                [combat, pvp, risk, '교전 의향'],
              ] as const
            ).map(([opts, value, setter, title]) => (
              <label key={title}>
                {title}
                <select value={value} onChange={(e) => setter(+e.target.value)}>
                  {opts.map((opt, i) => (
                    <option value={i} key={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <input
            aria-label="모집 안내"
            placeholder="예) 부팅 정원 보스 · 복원사 한 분"
            maxLength={60}
            value={text}
            onChange={(e) => write(e.target.value)}
          />
          <small>글은 15분간 유지합니다. 분배 규칙은 모임 창에서 파티장이 설정합니다.</small>
          {!validField(cmd) && (
            <small className="boardWarn">문자 수나 특수 문자를 확인하세요. {length}/90</small>
          )}
          <button disabled={busy || !validField(cmd)} className="boardSolid">
            {own ? '수정 저장' : '모집 시작'}
          </button>
        </form>
      )}
      {!editor && posts.length === 0 && (
        <div className="boardEmpty">
          <Users />
          <b>모집 중인 파티가 없습니다.</b>
          <small>목적지를 바꾸거나 직접 모집 글을 올려 보세요.</small>
        </div>
      )}
      {!editor &&
        posts.map((p) => {
          const mine = p.id === v.me.id
          const elapsed = Math.max(0, Math.floor((v.now - (p.until - 900000)) / 60000))
          return (
            <article className="boardPost" key={p.id}>
              <div className="boardRow">
                <strong>
                  <MapPin />
                  {zones[p.zone]}
                </strong>
                <small>
                  <Clock3 />
                  {clock(seconds(p.until, v.now))} 남음
                </small>
              </div>
              <div>{p.text}</div>
              <div className="boardRow">
                <small>
                  {mine ? '내 글' : p.name} · {elapsed ? elapsed + '분 전' : '방금'}
                </small>
                {mine ? (
                  <button onClick={() => send({ type: 'field', op: 'unlist' })}>모집 종료</button>
                ) : (
                  <div className="boardActions">
                    <button onClick={() => whisper(reply === p.id ? '' : p.id)}>귓속말</button>
                    <button
                      disabled={busy}
                      className="boardSolid"
                      onClick={() => {
                        send({ type: 'field', op: 'follow', id: p.id })
                        delay(v.now + 5000)
                      }}
                    >
                      참가 요청
                    </button>
                  </div>
                )}
              </div>
              {reply === p.id && <Speak view={v} send={send} recipient={p} />}
            </article>
          )
        })}
      {wait > v.now && <small>다음 발송까지 {seconds(wait, v.now)}초</small>}
      <Notice view={v} />
    </>
  )
}

export function Board(props: Props) {
  const { view: v } = props
  const [tab, go] = useState(0)
  const [selected, focus] = useState('')
  const nearby = v.players
    .filter((q) => q.id !== v.me.id)
    .sort((a, b) => Number(a.hp > 0) - Number(b.hp > 0) || distance(v.me, a) - distance(v.me, b))
  const person = nearby.find((q) => q.id === selected)
  return (
    <section className="board">
      <h2>수장원 게시판</h2>
      <nav className="boardChoices">
        {['모집', '채팅', '주변 ' + nearby.length].map((name, i) => (
          <button key={i} aria-pressed={i === tab} onClick={() => go(i)}>
            {name}
          </button>
        ))}
      </nav>
      {tab === 0 ? (
        <Recruitment {...props} />
      ) : tab === 1 ? (
        <>
          <Speak view={v} send={props.send} />
          <Notice view={v} />
        </>
      ) : (
        <>
          <div className="boardRow">
            <b>{zones[v.me.zone]}</b>
            <small>쓰러진 수장원부터 표시합니다.</small>
          </div>
          {!nearby.length && (
            <div className="boardEmpty">
              <Users />
              주변 수장원이 없습니다.
            </div>
          )}
          <div className="boardRoster">
            {nearby.map((q) => (
              <button key={q.id} aria-pressed={selected === q.id} onClick={() => focus(q.id)}>
                <strong>{q.name}</strong>
                <small>
                  {q.hp === 0 ? '구조 필요' : jobs[q.job!]?.name} · {distance(v.me, q).toFixed(1)}m
                </small>
              </button>
            ))}
          </div>
          {person && (
            <>
              <b>{person.name}</b>
              <PeerActions {...props} ally={person} />
            </>
          )}
        </>
      )}
    </section>
  )
}
