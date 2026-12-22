import { Raid, Responses, Diplomacy, GuildHall, PublicPanel } from './CommunityPanel'
export { CommunityHUD } from './CommunityPanel'
import { useState } from 'react'
import {
  Castle,
  Crown,
  Landmark,
  Shield,
  Users,
  Send,
  Flag,
  UserPlus,
  Handshake,
  Building,
} from 'lucide-react'
import {
  capacity,
  guildCost,
  guildLevel,
  roleLabels,
  captureSeconds,
  siegeRadius,
  siegeXs,
  siegeSeconds,
  formalCapacity,
  formalReserve,
  formalRadius,
  towerSeconds,
  writeSeconds,
  fuseHoldSeconds,
  type FormalView,
  type GroupKind,
  type Member,
  type Role,
  type SocialCmd,
} from '../shared/social'
import type { Cmd, View } from '../shared/protocol'
import { zones } from '../shared/catalog'
import { More, useFresh } from './Window'
import './social.css'

type Props = { view: View; send: (cmd: Cmd) => void; close: () => void; initialSiege?: boolean }
const fmt = (n: number) => n.toLocaleString('ko-KR')
const seconds = (end: number, now: number) => Math.max(0, Math.ceil((end - now) / 1000))
const label = {
  party: '파티',
  guild: '길드',
  bank: '길드 금고',
  siege: '성채',
  diplomacy: '길드 외교',
  hall: '길드 회관',
}
const icons = {
  party: Users,
  guild: Shield,
  bank: Landmark,
  siege: Castle,
  diplomacy: Handshake,
  hall: Building,
}
type Tab = keyof typeof label
const names = ['서쪽', '중앙', '동쪽']
const admin = (me?: Member) => me?.role === 'leader' || me?.role === 'officer'
const roleName = (kind: GroupKind, r: Role) =>
  kind === 'guild' ? roleLabels[r] : r === 'leader' ? '파티장' : '파티원'

const stageName = { ready: '자동 등록', fuses: '전력 퓨즈', towers: '기록탑', record: '부트 기록' }
const faction = (f: FormalView, id: string | null) =>
  id === f.sides[0]?.id ? '수비군' : id === f.sides[1]?.id ? '도전군' : '중립'
const clock = (s: number) => Math.floor(s / 60) + '분 ' + String(s % 60).padStart(2, '0') + '초'
const pointName = (f: FormalView | undefined, i: number) => {
  if (!f || f.stage === 'ready') return names[i]
  if (f.stage === 'fuses') return names[i] + ' 퓨즈'
  return i === 1 ? '중앙 기록' : names[i] + ' 탑'
}
function Points({ view }: { view: View }) {
  const { siege, guild } = view.social
  const f = siege.formal
  const mine = f ? f.side : guild?.id
  const nameOf = (id: string | null) => (f ? faction(f, id) : siege.teams.find((t) => t.id === id)?.name)
  return (
    <div className="guildPoints">
      {siege.points.map((p, i) => {
        const locked = f?.stage === 'towers' && i === 1
        const length = !f ? captureSeconds : f.stage === 'record' && i === 1 ? writeSeconds : towerSeconds
        const progress = Math.min(length, Math.floor(p.progress + 1e-8))
        return (
          <div key={i} className={p.owner ? (p.owner === mine ? 'mine' : 'rival') : ''}>
            <span>
              <Flag size={12} />
              {pointName(f, i)}
            </span>
            <strong>
              {locked
                ? '잠김'
                : p.contested
                  ? '경합'
                  : p.lead
                    ? nameOf(p.lead) + ' ' + progress + '/' + length
                    : nameOf(p.owner) || '중립'}
            </strong>
            <i style={{ width: (p.lead ? p.progress / length : p.owner ? 1 : 0) * 100 + '%' }} />
          </div>
        )
      })}
    </div>
  )
}

function formalGoal(view: View) {
  const { points, formal: f } = view.social.siege
  if (!f) return ''
  if (f.stage === 'ready') return '21시 개전 · 성채 안에서 자동 등록'
  if (f.stage === 'fuses' && !f.sides[1]) return '방어 훈련 · 도전군을 기다리는 중'
  if (f.stage === 'fuses')
    return f.gate
      ? '정문 개방 · 도전군 보급 완료'
      : '도전군 퓨즈 2개 유지 · ' + f.held + '/' + fuseHoldSeconds + '초'
  if (f.stage === 'towers') return '서쪽과 동쪽 탑을 모두 점령하세요'
  if (f.writer) return f.writer + ' 기록 중 · 피격 시 중단'
  if (points[0].owner && points[0].owner === points[2].owner && points[0].owner !== points[1].owner)
    return faction(f, points[0].owner) + ' 중앙 ' + siegeRadius + 'm 안에서 ' + writeSeconds + '초 기록'
  return (
    (points[1].owner ? faction(f, points[1].owner) + ' 기록 유지' : '기록 없음') + ' · 양쪽 탑을 점령하세요'
  )
}

export function SiegeHUD({ view, send }: Pick<Props, 'view' | 'send'>) {
  const order = view.social.rally
  const { siege, guild } = view.social
  const score = siege.teams.find((t) => t.id === guild?.id)?.score ?? 0
  const f = siege.formal
  const left = seconds(f?.until ?? siege.end, view.now)
  return (
    <div className="siegeHUD glass">
      {order && order.until > view.now && (!f || f.role === 'active') && (
        <button className="rallyGo" onClick={() => send({ type: 'move', x: siegeXs[order.point], z: 0 })}>
          <Flag size={14} />
          {order.by} · {pointName(f, order.point)} 집결 이동 {seconds(order.until, view.now)}초
        </button>
      )}
      {f ? (
        <>
          <div className="siegeLine">
            <b>{stageName[f.stage]}</b> {clock(left)}
            <span>
              {f.role === 'observer' ? '관전' : faction(f, f.side) + (f.role === 'reserve' ? ' 예비' : '')}
            </span>
          </div>
          {f.stage !== 'ready' && <Points view={view} />}
          <div className="socGoal">{formalGoal(view)}</div>
        </>
      ) : left > 0 ? (
        <>
          <div className="siegeLine">
            <b>부트 성채</b> {clock(left)} <span>우리 길드 {score}점</span>
          </div>
          <Points view={view} />
        </>
      ) : (
        <span>다음 점령전까지 {seconds(siege.next, view.now)}초</span>
      )}
    </div>
  )
}

function FormalDetails({ view }: { view: View }) {
  const { siege } = view.social
  const f = siege.formal
  return (
    <>
      {f && (
        <>
          <div className="socTitle">
            <b>{stageName[f.stage]}</b>
            <span>단계 종료 {clock(seconds(f.until, view.now))}</span>
          </div>
          {f.stage !== 'ready' && <Points view={view} />}
          <div className="socGoal">{formalGoal(view)}</div>
          {['수비', '도전'].map((name, i) => {
            const team = f.sides[i]
            return (
              <div className="socSide" key={i}>
                <b>{name}</b>
                <strong className={team?.id === f.side ? 'socMine' : ''}>
                  {team?.guilds.map((g) => g.name).join(' · ') || '등록 대기'}
                </strong>
                {team && (
                  <small>
                    {team.active}/{formalCapacity}명 · 예비 {team.reserve}
                  </small>
                )}
              </div>
            )
          })}
          {view.me.zone === 17 && (
            <p className="socMine">
              {f.role === 'reserve'
                ? '예비 명단에 등록했습니다. 자리가 비면 자동으로 합류합니다.'
                : f.role === 'observer'
                  ? '참가 정원에 들어야 전투와 점령을 할 수 있습니다.'
                  : f.stage === 'ready'
                    ? faction(f, f.side) + ' 등록 완료'
                    : faction(f, f.side) + ' 참가 중 · 다음 부활 ' + seconds(f.waveAt, view.now) + '초'}
            </p>
          )}
          {f.stage === 'record' && (
            <p>현재 완료 기록 · {siege.points[1].owner ? faction(f, siege.points[1].owner) : '없음'}</p>
          )}
        </>
      )}
      <h3>정규 공성전 · 토요일 21시</h3>
      <div className="socTimetable">
        <div aria-current={f?.stage === 'ready'}>
          <time>20:45</time>
          <span>성채에 입장하면 자동 등록합니다. 직전 성주가 수비하고 주간 공헌도 순으로 도전합니다.</span>
        </div>
        <div aria-current={f?.stage === 'fuses'}>
          <time>21:00</time>
          <span>
            퓨즈 {siegeRadius}m 안에서 {towerSeconds}초간 우세하면 점령합니다. 도전군이 퓨즈 2개를{' '}
            {fuseHoldSeconds}초 유지하면 정문이 열리고 체력과 마력을 30% 회복합니다.
          </span>
        </div>
        <div aria-current={f?.stage === 'towers'}>
          <time>21:10</time>
          <span>
            정문이 열립니다. 서쪽과 동쪽 탑의 {formalRadius}m 안에서 {towerSeconds}초 동안 우세하면
            점령합니다. 동수면 멈춥니다.
          </span>
        </div>
        <div aria-current={f?.stage === 'record'}>
          <time>21:30</time>
          <span>
            두 탑을 가진 진영은 중앙 {siegeRadius}m 안에서 {writeSeconds}초간 자동 기록합니다. 기록자 피격,
            이탈, 탑 상실 시 중단됩니다.
          </span>
        </div>
        <div>
          <time>21:40</time>
          <span>마지막 기록을 마친 진영이 승리합니다. 완료된 기록이 없으면 수비군이 이깁니다.</span>
        </div>
      </div>
      <More>
        <p>
          한국 시간 기준 · 진영당 최대 2개 길드, {formalCapacity}명과 예비 {formalReserve}명입니다. 이탈 후
          60초가 지나면 예비 인원이 합류합니다. 부활은 20초마다 진행합니다.
        </p>
      </More>
    </>
  )
}

function Battle({ view, send, close }: Props) {
  const { siege, guild } = view.social
  const inBattle = view.me.zone === 17
  const recent = siege.history.filter((line) => !siege.honors?.includes(line))
  const travel = (zone: number) => {
    send({ type: 'travel', zone })
    close()
  }
  return (
    <div className="cols two">
      <div>
        <div className="socTitle">
          <b>부트 성채</b>
          <span>
            {siege.formal
              ? '토요 정규전'
              : siege.end
                ? '점령전 종료 ' + clock(seconds(siege.end, view.now))
                : siege.next > view.now
                  ? '대기 ' + seconds(siege.next, view.now) + '초'
                  : '입장 대기'}
          </span>
        </div>
        <div className="socCrown">
          <Crown size={16} />
          성주 · {siege.holder?.name ?? '중립'}
        </div>
        {inBattle ? (
          <button className="socMain" onClick={() => travel(0)}>
            중앙홀로 귀환
          </button>
        ) : (
          <button className="socMain" disabled={!guild || view.me.carrying} onClick={() => travel(17)}>
            {!guild
              ? '길드 가입 후 입장할 수 있습니다'
              : view.me.carrying
                ? '운반을 먼저 완료하세요'
                : '부트 성채 입장'}
          </button>
        )}
        {inBattle &&
          admin(guild?.members.find((m) => m.id === view.me.id)) &&
          (siege.formal
            ? siege.formal.role === 'active' && siege.formal.stage !== 'ready'
            : siege.end > view.now) && (
            <>
              <h3>길드 집결 신호 · 20초 표시</h3>
              <div className="rallyGrid">
                {siegeXs.map((_, point) => (
                  <button
                    key={point}
                    disabled={
                      (siege.formal?.stage === 'towers' && point === 1) ||
                      (view.social.rally?.until ?? 0) > view.now + 15000
                    }
                    onClick={() => {
                      send({ type: 'social', op: 'rally', point })
                      close()
                    }}
                  >
                    {pointName(siege.formal, point)} 집결
                  </button>
                ))}
              </div>
              <p>성채 안의 길드원만 볼 수 있습니다. 신호를 누르면 거점으로 이동합니다.</p>
            </>
          )}
        {!siege.formal && (
          <>
            <h3>일반 점령전 · {siegeSeconds / 60}분</h3>
            <Points view={view} />
            <div className="socScores">
              {[...siege.teams]
                .sort((a, b) => b.score - a.score)
                .map((t) => (
                  <div key={t.id} className={t.id === guild?.id ? 'socMine' : ''}>
                    <span>{t.name}</span>
                    <b>
                      {t.score}점 · 리그 {t.contestedScore ?? 0}점 ({Math.min(t.rounds ?? 0, 3)}/3)
                    </b>
                  </div>
                ))}
            </div>
            <p>
              반경 {siegeRadius}m 안에서 {captureSeconds}초 동안 아군이 더 많으면 거점을 차지합니다. 동수면
              점령이 멈춥니다.
            </p>
            <p>
              10초마다 거점당 1점입니다. 살아 있는 길드원이 전장에 있어야 점수를 받습니다. 한 길드만 참가하면
              훈련으로 기록합니다.
            </p>
          </>
        )}
        <details className="leagueTable">
          <summary>주간 점령 리그 · {view.social.ladder?.[0]?.name ?? '첫 대전 대기'}</summary>
          <p>
            일반전에서 10초마다 두 길드 이상이 거점에 서 있으면 해당 길드의 거점 점수를 따로 기록합니다. 3회
            이상 참여한 길드가 둘 이상이고 최고점이 1점 이상이면 리그에 반영합니다.
          </p>
          <p>
            단독 1위 승점 3 · 공동 1위 각 1 · 월요일 오전 5시 초기화 (한국 시간). 승점, 승리 수, 누적 거점
            점수 순으로 상위 10개 길드를 표시합니다.
          </p>
          {(view.social.ladder ?? []).map((r, i) => (
            <div key={r.id} className="leagueRow">
              <b>
                {i + 1}. {r.name}
              </b>
              <span>
                {r.games}전 {r.wins}승 {r.draws}무
              </span>
              <b>{r.points}점</b>
            </div>
          ))}
        </details>
        <More label="이번 주 순위와 수선 기금">
          <PublicPanel view={view} send={send} close={close} />
        </More>
      </div>
      <div>
        <FormalDetails view={view} />
        {!!siege.honors?.length && (
          <>
            <h3>역대 성주</h3>
            {siege.honors.map((line, i) => (
              <div key={i} className="socEntry">
                {line}
              </div>
            ))}
          </>
        )}
        <h3>지난 전투</h3>
        {recent.length ? (
          recent.map((line, i) => (
            <div className="socEntry" key={i}>
              {line}
            </div>
          ))
        ) : (
          <p>아직 훈련과 일반 점령전 기록이 없습니다.</p>
        )}
      </div>
    </div>
  )
}

function Treasury({ view, send }: Props) {
  const [value, amount] = useState('')
  const { guild, bank } = view.social
  const me = guild?.members.find((m) => m.id === view.me.id)
  if (!bank || !guild) return <p>길드에 가입하면 금고와 거래 기록을 확인할 수 있습니다.</p>
  const n = Number(value)
  const issue = (op: 'withdraw' | 'deposit') => {
    send({ type: 'social', op, amount: n })
    amount('')
  }
  const valid = Number.isInteger(n) && n > 0 && n <= 1000000
  const q = bank.pending
  return (
    <>
      <div className="socTitle">
        <b>{guild.name} 금고</b>
        <span>{fmt(bank.balance)} 크레딧</span>
      </div>
      <small>
        내 잔액 {fmt(view.me.credits)} · 오늘 길드 출금 {fmt(bank.withdrawn)}
      </small>
      <p>
        길드장과 부관이 출금할 수 있습니다. 하루 출금 합계가 5,000을 넘으면 다른 임원 한 명의 승인이
        필요합니다.
      </p>
      <div className="socRow">
        <input
          aria-label="크레딧 금액"
          inputMode="numeric"
          type="number"
          min={1}
          max={1000000}
          value={value}
          onChange={(e) => amount(e.target.value)}
          placeholder="크레딧 금액"
        />
        <button disabled={!valid || n > view.me.credits} onClick={() => issue('deposit')}>
          입금
        </button>
        {admin(me) && (
          <button disabled={!valid || n > bank.balance || !!q} onClick={() => issue('withdraw')}>
            {n + bank.withdrawn > 5000 ? '출금 요청' : '출금'}
          </button>
        )}
      </div>
      {q && (
        <div className="socInvite">
          <div>
            {q.name} · {fmt(q.amount)} 출금 요청<small>{seconds(q.expires, view.now)}초 남음</small>
          </div>
          {admin(me) && (
            <>
              {q.by !== view.me.id && (
                <button onClick={() => send({ type: 'social', op: 'approve', id: q.id })}>승인</button>
              )}
              <button onClick={() => send({ type: 'social', op: 'reject', id: q.id })}>
                {q.by === view.me.id ? '취소' : '거절'}
              </button>
            </>
          )}
        </div>
      )}
      <h3>입출금 기록</h3>
      {bank.ledger.length ? (
        bank.ledger.map((r, i) => (
          <div className="socEntry" key={i}>
            <div>
              <b>{r.name}</b>{' '}
              <small>{new Date(r.time + 32400000).toISOString().slice(5, 16).replace('T', ' ')}</small>
              {r.approvedBy && <small> · {r.approvedBy} 승인</small>}
            </div>
            <strong className={r.amount < 0 ? 'danger' : 'socMine'}>
              {r.amount > 0 ? '+' : ''}
              {fmt(r.amount)}
            </strong>
          </div>
        ))
      ) : (
        <p>거래 내역이 없습니다.</p>
      )}
    </>
  )
}

function Group({ view, send, kind }: Props & { kind: GroupKind }) {
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [confirm, setConfirm] = useState<{ message: string; cmd: SocialCmd } | null>(null)
  const group = view.social[kind]
  const me = group?.members.find((m) => m.id === view.me.id)
  const isGuild = kind === 'guild'
  const blocked = isGuild && view.me.zone === 17
  const submit = (op: 'invite' | 'create') => {
    const clean = name.trim().normalize('NFC')
    if (!/^[가-힣a-zA-Z0-9]{2,12}$/.test(clean)) return
    if (op === 'create')
      setConfirm({
        message: '‘' + clean + '’ 길드를 ' + fmt(guildCost) + ' 크레딧에 창설할까요?',
        cmd: { type: 'social', op, group: 'guild', name: clean },
      })
    else send({ type: 'social', op, group: kind, name: clean })
    setName('')
  }
  const chat = () => {
    if (text.trim()) {
      send({ type: 'social', op: 'chat', group: kind, text: text.trim() })
      setText('')
    }
  }
  const lines = view.messages.filter((m) => m.startsWith('[' + label[kind] + '] ')).slice(-4)
  const confirmBar = confirm && (
    <div className="socInvite">
      <div>{confirm.message}</div>
      <button
        onClick={() => {
          send(confirm.cmd)
          setConfirm(null)
        }}
      >
        확인
      </button>
      <button onClick={() => setConfirm(null)}>취소</button>
    </div>
  )
  const create = isGuild && !group
  const low = view.me.level < guildLevel || view.me.credits < guildCost
  return (
    <>
      {group ? (
        <div className="socTitle">
          <b>{group.name}</b>
          <span>
            {group.members.length} / {capacity[kind]}명
          </span>
        </div>
      ) : isGuild ? (
        <>
          <h3>길드 만들기</h3>
          <p>
            길드는 최대 {capacity.guild}명입니다. 창설에는 {guildLevel}레벨과 {fmt(guildCost)} 크레딧이
            필요합니다. 기존 길드는 초대를 받아 가입할 수 있습니다.
          </p>
          <small>
            현재 Lv.{view.me.level} · {fmt(view.me.credits)} 크레딧
          </small>
        </>
      ) : (
        <>
          <h3>함께할 사람을 초대하세요</h3>
          <p>초대를 보내면 최대 5명의 파티가 만들어집니다. 가까이에서 함께 싸우면 경험치를 나눠 받습니다.</p>
        </>
      )}
      {(!group || admin(me)) && (
        <form
          className="socRow"
          onSubmit={(e) => {
            e.preventDefault()
            submit(create ? 'create' : 'invite')
          }}
        >
          <input
            aria-label={create ? '길드 이름' : '초대할 캐릭터 이름'}
            placeholder={create ? '길드 이름 2~12자' : '초대할 캐릭터 이름'}
            maxLength={12}
            minLength={2}
            required
            list={create ? undefined : 'socNames'}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {!create && (
            <datalist id="socNames">
              {view.players
                .filter((p) => p.id !== view.me.id)
                .map((p) => (
                  <option value={p.name} key={p.id} />
                ))}
            </datalist>
          )}
          <button disabled={(create && low) || !name.trim() || group?.members.length === capacity[kind]}>
            <UserPlus />
            {create ? '창설' : '초대'}
          </button>
        </form>
      )}
      {confirmBar}
      {group && (
        <>
          <div className="socMembers">
            {group.members.map((m) => (
              <div className="socMember" key={m.id}>
                <div className="socMemberName">
                  <b className={m.id === view.me.id ? 'socMine' : ''}>
                    {m.role === 'leader' && <Crown />}
                    {m.name}
                  </b>
                  <small>
                    Lv.{m.level} · {m.online ? zones[m.zone] || '원정 중' : '오프라인'}
                  </small>
                  {m.online && (
                    <div className="socHealth" title={m.hp + ' / ' + m.maxHp}>
                      <i style={{ width: (100 * m.hp) / m.maxHp + '%' }} />
                    </div>
                  )}
                </div>
                {me?.role === 'leader' && m.id !== me.id ? (
                  <div className="socRoster">
                    <select
                      aria-label={m.name + ' 직책'}
                      value={m.role}
                      onChange={(e) => {
                        const role = e.target.value as Role
                        const cmd: SocialCmd = { type: 'social', op: 'role', group: kind, id: m.id, role }
                        if (role === 'leader')
                          setConfirm({ message: m.name + ' 님에게 대표를 넘길까요?', cmd })
                        else send(cmd)
                      }}
                    >
                      {(Object.keys(roleLabels) as Role[])
                        .filter((r) => isGuild || r === 'member' || r === 'leader')
                        .map((r) => (
                          <option key={r} value={r}>
                            {roleName(kind, r)}
                          </option>
                        ))}
                    </select>
                    <button
                      disabled={isGuild && m.zone === 17}
                      onClick={() =>
                        setConfirm({
                          message: m.name + ' 님을 내보낼까요?',
                          cmd: { type: 'social', op: 'kick', group: kind, id: m.id },
                        })
                      }
                    >
                      추방
                    </button>
                  </div>
                ) : (
                  <small>{roleName(kind, m.role)}</small>
                )}
              </div>
            ))}
          </div>
          <div className="socHistory">
            {lines.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
          <form
            className="socRow"
            onSubmit={(e) => {
              e.preventDefault()
              chat()
            }}
          >
            <input
              maxLength={100}
              placeholder={label[kind] + ' 채팅'}
              aria-label={label[kind] + ' 채팅'}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button disabled={!text.trim()}>
              <Send />
              전송
            </button>
          </form>
          <div className="socLeave">
            {blocked && <small>탈퇴하려면 성채에서 귀환하세요.</small>}
            <button
              disabled={blocked}
              onClick={() =>
                setConfirm({
                  message:
                    group.members.length === 1
                      ? '마지막 구성원입니다. 모임을 해산할까요?'
                      : label[kind] + '에서 탈퇴할까요?',
                  cmd: { type: 'social', op: 'leave', group: kind },
                })
              }
            >
              {label[kind]} 탈퇴
            </button>
          </div>
        </>
      )}
    </>
  )
}

export default function Social(props: Props) {
  const { view, send } = props
  const s = view.social
  const [tab, select] = useState<Tab>(() => (props.initialSiege ? 'siege' : (s.invites[0]?.group ?? 'party')))
  const last = useFresh(view)
  return (
    <section className="soc">
      {!props.initialSiege && (
        <nav>
          {(Object.keys(label) as Tab[])
            .filter((k) => k !== 'siege')
            .map((k) => {
              const Icon = icons[k]
              return (
                <button key={k} aria-pressed={tab === k} onClick={() => select(k)}>
                  <Icon />
                  {label[k]}
                </button>
              )
            })}
        </nav>
      )}
      <Responses {...props} />
      {s.invites.map((v) => (
        <div className="socInvite" key={v.id}>
          <div>
            {v.name} · {label[v.group]} 초대
            <small>
              {v.sender} · {seconds(v.expires, view.now)}초 남음
            </small>
          </div>
          <button
            onClick={() => {
              send({ type: 'social', op: 'accept', id: v.id })
              select(v.group)
            }}
          >
            수락
          </button>
          <button onClick={() => send({ type: 'social', op: 'decline', id: v.id })}>거절</button>
        </div>
      ))}
      {tab === 'hall' ? (
        <GuildHall {...props} />
      ) : tab === 'diplomacy' ? (
        <Diplomacy {...props} />
      ) : tab === 'bank' ? (
        <Treasury {...props} />
      ) : tab === 'siege' ? (
        <Battle {...props} />
      ) : (
        <div className={tab === 'party' && s.party ? 'cols two' : ''}>
          <section>
            <Group key={tab} kind={tab} {...props} />
          </section>
          {tab === 'party' && <Raid {...props} />}
        </div>
      )}
      {last && (
        <div className="socNotice" role="status">
          {last}
        </div>
      )}
    </section>
  )
}
