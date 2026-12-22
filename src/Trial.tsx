import { useState } from 'react'
import { Bell, Check, Crown, Feather, Flame, Hourglass, Moon, Sailboat, Save } from 'lucide-react'
import { areas, countExhibits, episodes, hasExhibit, objectives, progress } from '../shared/expedition'
import type { View } from '../shared/protocol'
import {
  displayDisk,
  trialArt,
  trialBoard,
  trialSeason,
  trialTitles,
  type TrialCmd,
  type TrialState,
} from '../shared/trial'
import './trial.css'

type Props = { view: View; send: (c: TrialCmd) => void; close: () => void; travel: (zone: number) => void }
type Board = ReturnType<typeof trialBoard>
const drawings = [Moon, Hourglass, Flame, Feather, Bell, Crown, Sailboat]
const steps = {
  floor: '01 · 빈 박자',
  drawers: '02 · 겹친 그림',
  wire: '03 · 두 서명',
  verdict: '04 · 마지막 한 칸',
  closed: '판결문',
}
const endings = ['명부에 내 이름으로 증언한다.', '다음 사람을 위해 한 칸을 비워 둔다.']

function Preview({ view: { me }, send, travel, close }: Props) {
  const index = areas.findIndex((_, i) => !hasExhibit(me, i))
  const area = areas[index],
    p = area && progress(me, index)
  const next = p?.ready ? 0 : p?.fieldDone ? index + 9 : index + 1
  const target = p?.ready ? '중앙홀' : p?.fieldDone ? area.dungeon : area?.name
  return (
    <>
      <div className="trialTerminal">
        <code>A:\&gt; TYPE OLDDOS.BBS</code>
        <strong>기증자 명부　[ ? ? ? ? ? ? ? ? ]</strong>
      </div>
      <p>
        폐관하던 밤, 파란 디스켓에서 여덟 이름이 사라졌다. 집행관 Mahoraga가 중복 파일을 지우기 전에 기증자를
        밝혀야 한다.
      </p>
      <div className="trialRow">
        <strong>개인 전시품</strong>
        <b>{countExhibits(me)} / 8</b>
      </div>
      <div className="trialBar">
        {areas.map((a, i) => (
          <span key={a.name} title={a.exhibit} className={hasExhibit(me, i) ? 'lit' : ''} />
        ))}
      </div>
      {p && (
        <p>
          <b>다음 전시 · {area.exhibit}</b>
          <br />
          {p.ready
            ? '중앙홀의 의뢰 수첩에서 전시품을 등록하세요.'
            : p.fieldDone
              ? area.dungeon + '에서 의뢰 수첩을 열고 단서를 조사하세요.'
              : area.name + '에서 몬스터 사냥 ' + p.field + ' / ' + objectives[index].field}
        </p>
      )}
      <small>첫 판결 보상 · 결말에 따른 영구 칭호와 빈 디스켓</small>
      {p ? (
        <button className="gold" onClick={() => (me.zone === next ? close() : travel(next))}>
          {me.zone === next ? '현장으로 돌아가기' : target + ' 이동'}
        </button>
      ) : (
        <button
          className="gold"
          onClick={() => (me.zone === 0 ? send({ type: 'trial', op: 'start', rev: 0 }) : travel(0))}
        >
          {me.zone === 0 ? '재판 시작' : '중앙홀로 이동'}
        </button>
      )}
    </>
  )
}

function Floor({ board, moon, step }: { board: Board; moon: number; step: (choice: number) => void }) {
  return (
    <>
      <strong>Moonlord</strong>
      <p>
        {
          [
            '“종이 울릴 때마다 한 줄씩 사라져.”',
            '“네가 남겨 둔 쉼표, 지금이야.”',
            '“네가 되살린 마지막 음이 길을 알려 줄 거야.”',
          ][moon]
        }
        <br />세 번 모두 삭제 표시가 없는 열로 피하세요.
      </p>
      <div className="trialGrid trialFloor">
        {[0, 1, 2, 3].map((i) => (
          <button
            key={i}
            onClick={() => step(i)}
            aria-label={i + 1 + '열 · ' + board.strikes.map((c) => (c === i ? '삭제' : '통과')).join(', ')}
          >
            {board.strikes.map((c) => (
              <span key={c} className={c === i ? 'cut' : ''}>
                {c === i ? '×' : '·'}
              </span>
            ))}
            <strong>{i + 1}열</strong>
          </button>
        ))}
      </div>
    </>
  )
}

function Evidence({
  board,
  s,
  send,
  now,
}: {
  board: Board
  s: TrialState
  send: Props['send']
  now: number
}) {
  const [picks, select] = useState<number[]>([])
  const wiring = s.stage === 'wire'
  const seconds = Math.max(0, Math.ceil(((s.until ?? 0) - now) / 1000))
  const inputs = board.drawers.filter((d, i) => board.drawers.some((r, j) => j !== i && r.art === d.art))
  const full = picks.length === 2
  const submit = () => {
    if (full) send({ type: 'trial', op: wiring ? 'wire' : 'merge', rev: s.rev, picks: [picks[0], picks[1]] })
  }
  if (wiring && !seconds)
    return (
      <>
        <strong>단자에 불이 꺼졌다.</strong>
        <p>포갠 그림은 그대로 남아 있다. 단자를 다시 켜고 두 사람의 서명을 옮기자.</p>
        <button className="gold" onClick={() => send({ type: 'trial', op: 'retry', rev: s.rev })}>
          단자 다시 켜기 · 15초
        </button>
      </>
    )
  return (
    <>
      {wiring ? (
        <div className="trialRow">
          <strong>서명 단자</strong>
          <b role="timer">{seconds}초</b>
        </div>
      ) : (
        <strong>Mahoraga</strong>
      )}
      {wiring ? (
        <>
          <p>두 서명을 A, B 순서로 연결하세요.</p>
          <div className="trialSockets">
            {inputs.map(({ name }, i) => (
              <div key={name}>
                <code>{i ? 'B' : 'A'}</code> {name} <span>{board.names[picks[i]] ?? '＿'}</span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p>
          “같은 파일을 두 장씩 둘 자리는 없다.”
          <br />
          그림이 같은 서랍 두 개를 고르세요.
        </p>
      )}
      <div className="trialGrid">
        {board.drawers.map(({ name, art }, i) => {
          const Drawing = drawings[trialArt.indexOf(art)]
          const position = picks.indexOf(i)
          const pressed = position !== -1
          return (
            <button
              key={i}
              aria-pressed={pressed}
              onClick={() => select(pressed ? picks.filter((n) => n !== i) : full ? [i] : [...picks, i])}
            >
              {wiring ? (
                <>
                  <code>{pressed ? (position ? 'B' : 'A') : '·'}</code>
                  {board.names[i]}
                </>
              ) : (
                <>
                  <Drawing />
                  {art}
                  <small>{name}</small>
                  {pressed && <Check className="trialCheck" />}
                </>
              )}
            </button>
          )
        })}
      </div>
      {!wiring && <small>포개면 서명을 옮기는 15초가 시작됩니다.</small>}
      <button className="gold" disabled={!full} onClick={submit}>
        {wiring ? '서명 연결' : '서랍 포개기'} · {picks.length}/2
      </button>
    </>
  )
}

function Verdict({ s, me, send }: { s: TrialState; me: View['me']; send: Props['send'] }) {
  const prior = s.verdict ?? (me.quests?.decisions[8] ?? 0) - 1
  const [chosen, choose] = useState(prior)
  return (
    <>
      <strong>Mahoraga</strong>
      <p>“그림은 한 장, 서명은 두 개라… 여덟 이름을 모두 살려 두지. 마지막 한 칸엔 누구를 적을 테냐?”</p>
      {episodes[8].options.map((option, index) =>
        prior >= 0 && prior !== index ? null : (
          <button
            key={index}
            aria-pressed={chosen === index}
            className="trialChoice"
            onClick={() => choose(index)}
          >
            <strong>
              {option} · {trialTitles[index]}
            </strong>
            <small>{endings[index]}</small>
          </button>
        ),
      )}
      <small>
        {prior >= 0 ? '앞서 남긴 증언으로 판결을 확정합니다.' : '확정한 결말과 칭호는 바꿀 수 없습니다.'}
      </small>
      <button
        className="gold"
        disabled={chosen < 0}
        onClick={() => send({ type: 'trial', op: 'verdict', rev: s.rev, choice: chosen })}
      >
        판결 확정
      </button>
    </>
  )
}

function Closing({ s, view: { me, now }, send, travel, close }: Props & { s: TrialState }) {
  const season = trialSeason(now)
  const record = s.records[0]
  return (
    <>
      <strong>「{s.title}」</strong>
      <p>
        하늘소가 낡은 명찰을 뒤집었다. 뒷면에는 첫날 당신이 적은 이름, <b>{me.name}</b>이 새겨져 있었다.
      </p>
      <div className="trialTerminal">
        <code>A:\&gt; TYPE OLDDOS.BBS</code>
        <strong>{trialBoard(s.seed).names.join(' · ')}</strong>
        <span>09　{s.verdict === 0 ? me.name : '________　다음 기증자'}</span>
      </div>
      <p>{s.verdict === 0 ? '명부 아래, 당신의 서명이 마른다.' : '당신의 사본이 다음 방문객을 기다린다.'}</p>
      <div className="trialRow">
        <Save />
        <strong>빈 디스켓</strong>
        <small>{displayDisk(s, now) ? '개인 전시 중' : '내일 0시 전시 · 한국 시간'}</small>
      </div>
      <div className="trialRecords">
        {record.season !== season && <small>시즌 {season} · 아직 기록이 없습니다.</small>}
        {s.records.map((r) => (
          <div className="trialRow" key={r.season}>
            <strong>
              시즌 {r.season} · {r.clears}회
            </strong>
            <span>
              최고 {r.bestMisses}실수 · {(r.bestMs / 1000).toFixed(1)}초
            </span>
          </div>
        ))}
      </div>
      <small>실수가 적을수록, 동점이면 빠를수록 좋은 기록입니다.</small>
      <button className="gold" onClick={close}>
        박물관으로 돌아가기
      </button>
      <button
        className="trialAgain"
        onClick={() => (me.zone === 0 ? send({ type: 'trial', op: 'start', rev: s.rev }) : travel(0))}
      >
        {me.zone === 0 ? '기록에 다시 도전' : '중앙홀로 이동'}
      </button>
    </>
  )
}

export default function Trial(props: Props) {
  const {
    view: { me, now },
    send,
    travel,
  } = props
  const s = me.trial
  const board = s && trialBoard(s.seed)
  return (
    <section className="trial">
      <h2>삭제국 재판</h2>
      <div className="trialRow trialPhase">
        <code>OLDDOS.BBS</code>
        <span>{s ? steps[s.stage] : '시즌 ' + trialSeason(now) + ' · 한 칸의 자비'}</span>
      </div>
      {!s || !board ? (
        <Preview {...props} />
      ) : s.stage === 'closed' ? (
        <Closing {...props} s={s} />
      ) : me.zone !== 0 ? (
        <button className="gold" onClick={() => travel(0)}>
          중앙홀로 이동
        </button>
      ) : (
        <>
          {s.wrong && (
            <div role="alert" className="trialWarn">
              {s.stage === 'floor'
                ? '삭제 선에 닿았습니다. 다른 열로 피하세요.'
                : s.stage === 'drawers'
                  ? '그림이 다릅니다. 다시 두 장을 고르세요.'
                  : '서명이 다릅니다. 단자 순서를 확인하세요.'}
            </div>
          )}
          {s.stage === 'floor' ? (
            <Floor
              board={board}
              moon={me.quests?.decisions[4] ?? 0}
              step={(choice) => send({ type: 'trial', op: 'step', choice, rev: s.rev })}
            />
          ) : s.stage === 'verdict' ? (
            <Verdict me={me} send={send} s={s} />
          ) : (
            <Evidence key={s.rev} board={board} s={s} send={send} now={now} />
          )}
          <div className="trialRow trialFoot">
            <small>
              시즌 {trialSeason(now)} · 실수 {s.misses}회
            </small>
            <small>{Math.max(0, Math.floor((now - s.startedAt) / 1000))}초 경과</small>
          </div>
        </>
      )}
    </section>
  )
}
