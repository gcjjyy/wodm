import Exhibit from './Exhibit'
import { useState, type ReactNode } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  Compass,
  Disc3,
  Flame,
  Landmark,
  LockKeyhole,
  MessageCircle,
  ScrollText,
  ShieldCheck,
  Star,
  Swords,
  Trophy,
  Users,
} from 'lucide-react'
import type { Cmd, Self, View } from '../shared/protocol'
import {
  areas,
  areaIndex,
  bit,
  countExhibits,
  episodes,
  hasExhibit,
  namedReady,
  objectives,
  progress,
} from '../shared/expedition'
import { npcs, zones } from '../shared/catalog'
import './expedition.css'

type Props = {
  view: View
  send: (cmd: Cmd) => void
  close: () => void
  travel?: (zone: number) => void
  initialNpc?: number
  gallery?: boolean
  initialArea?: number
  meet?: (i: number) => void
}
type Detail = { me: Self; index: number; send: Props['send']; go: (zone: number) => void }
const tabs = [
  { name: '지역 의뢰', icon: ScrollText },
  { name: '인물 외전', icon: Users },
  { name: '전시실', icon: Landmark },
]

function Task({
  done,
  icon,
  title,
  children,
}: {
  done: boolean
  icon: ReactNode
  title: string
  children: ReactNode
}) {
  return (
    <section className={'qTask' + (done ? ' qDone' : '')}>
      <div className="qSymbol">{done ? <Check /> : icon}</div>
      <div>
        <h4>{title}</h4>
        {children}
      </div>
    </section>
  )
}
function Region({ me, index: i, go, send }: Detail) {
  const a = areas[i],
    goal = objectives[i],
    s = progress(me, i)
  const inField = me.zone === i + 1,
    inDepth = me.zone === i + 9
  function register() {
    if (i === 0) send({ type: 'exhibit' })
    else send({ type: 'quest', op: 'register', index: i })
  }
  return (
    <>
      <div className="qHead">
        <strong>{a.name}</strong>
        <small>Lv. {a.level} 이상 권장</small>
        <code>{a.path}</code>
      </div>
      <div className="qGo">
        <button disabled={inField} onClick={() => go(i + 1)}>
          <Compass />
          {inField ? '현재 필드' : a.name}
          {!inField && <ArrowUpRight />}
        </button>
        <button disabled={inDepth} onClick={() => go(i + 9)}>
          <Disc3 />
          {inDepth ? '현재 지하' : a.dungeon}
          {!inDepth && <ArrowUpRight />}
        </button>
      </div>
      <Task done={s.fieldDone} icon={<Swords />} title={a.missions[0]}>
        <div className="qStatus">{s.fieldDone ? goal.hint : goal.find}</div>
        {!s.fieldDone && (
          <>
            <div className="qStatus">
              필드 사냥 {s.field} / {goal.field} {i !== 0 && ' · 광석 2개'}
            </div>
            <div className="qProgress">
              <span style={{ width: (100 * s.field) / goal.field + '%' }} />
            </div>
          </>
        )}
      </Task>
      <Task done={s.displayed} icon={<Flame />} title={a.missions[1]}>
        {s.displayed ? (
          <div className="qStatus">{a.exhibit} 전시 완료</div>
        ) : (
          <>
            <div className="qStatus">
              {a.exhibit} · {s.exhibitCredits} Cr · 광석 {s.ore}개
            </div>
            {!s.unlocked && <div className="qWarn">먼저 전시품 일곱 점을 등록하세요.</div>}
            {s.ready && (
              <button className="qClaim" onClick={() => (me.zone === 0 ? register() : go(0))}>
                {me.zone === 0 ? a.exhibit + ' 전시하기' : '중앙홀로 돌아가기'}
                <ChevronRight />
              </button>
            )}
            {!s.ready && s.unlocked && i !== 0 && (
              <div className="qStatus">필드 사냥 후 {a.dungeon}에서 아래 단서를 조사하세요.</div>
            )}
          </>
        )}
      </Task>
      {s.fieldDone && s.unlocked && (
        <div className="qClue" aria-live="polite">
          <strong>
            <BookOpen />
            {a.dungeon} · {s.solved ? '판독 완료' : '단서 조사'}
            {i === 0 && !s.solved && ' (선택)'}
          </strong>
          {s.solved ? (
            <p>{goal.solved}</p>
          ) : !inDepth ? (
            <button onClick={() => go(i + 9)}>
              지하로 이동해 판독
              <ArrowUpRight />
            </button>
          ) : (
            <>
              <p>{goal.puzzle}</p>
              {bit(me.quests?.missed, i) && (
                <div className="qWarn">판독 실패 · 위의 사냥 단서를 다시 확인하세요.</div>
              )}
              <div className="qAnswers">
                {goal.answers.map((answer, k) => (
                  <button
                    key={answer}
                    onClick={() => send({ type: 'quest', op: 'inspect', index: i, choice: k })}
                  >
                    {answer}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      <Task done={s.side} icon={<ShieldCheck />} title={a.missions[2]}>
        <div className="qStatus">
          지하 사냥 {s.underground} / {goal.underground} · 단서 {s.solved ? '확인' : '필요'} · {goal.credits}{' '}
          Cr · {a.level * 9} XP
        </div>
        {s.sideReady && (
          <button className="qClaim" onClick={() => send({ type: 'quest', op: 'side', index: i })}>
            조사 보상 받기
            <ChevronRight />
          </button>
        )}
      </Task>
      <Task done={s.boss} icon={<Trophy />} title={a.missions[3]}>
        <div className="qStatus">
          {a.boss} {s.boss ? '토벌 완료' : '처치'} · 「{a.title}」 · {s.bossCredits} Cr
        </div>
      </Task>
    </>
  )
}

function Story({ me, index, send, go }: Detail) {
  const ep = episodes[index],
    npc = npcs[index],
    decision = me.quests?.decisions[index] ?? 0
  const [chosen, select] = useState<number | null>(null)
  const talked = bit(me.quests?.talked, index)
  const eligible = ep.eligible(me)
  return (
    <>
      <div className="qHead">
        <strong>{ep.title}</strong>
      </div>
      <div className="qPortrait">
        <Users />
        <span>
          <b>{npc.name}</b> · {npc.role}
        </span>
      </div>
      <p className="qQuote">“{ep.line}”</p>
      {decision > 0 ? (
        <div className="qClue">
          <strong>
            <Check />
            {ep.options[decision - 1]}
          </strong>
          <p>{ep.endings[decision - 1]}</p>
          <small>외전 완료 · 붉은 앰풀 3개 지급</small>
        </div>
      ) : (
        <>
          <Task done={talked} icon={<MessageCircle />} title={npc.name + ' 만나기'}>
            <div className="qStatus">
              {zones[npc.zone]} · {talked ? '대화 완료' : '인물의 이름표를 눌러 대화하세요.'}
            </div>
            {!talked && me.zone !== npc.zone && (
              <button className="qClaim" onClick={() => go(npc.zone)}>
                {zones[npc.zone]} 이동
                <ArrowUpRight />
              </button>
            )}
          </Task>
          <Task done={eligible} icon={<Star />} title={ep.requires}>
            <div className="qStatus">보상 · 붉은 앰풀 3개와 개인 기록</div>
          </Task>
          {namedReady(me, index) && (
            <div className="qClue">
              <strong>이야기에 남길 한 가지 선택</strong>
              <div className="qAnswers">
                {ep.options.map((option, i) => (
                  <button aria-pressed={chosen === i} key={option} onClick={() => select(i)}>
                    {option}
                  </button>
                ))}
              </div>
              {chosen !== null && (
                <>
                  <p>기록을 남기면 선택을 바꿀 수 없습니다.</p>
                  <button
                    className="qClaim"
                    onClick={() => send({ type: 'quest', op: 'choice', index, choice: chosen })}
                  >
                    선택 확정
                    <ChevronRight />
                  </button>
                </>
              )}
            </div>
          )}
        </>
      )}
    </>
  )
}

function Gallery({ me, open }: { me: Self; open: (i: number) => void }) {
  const complete = countExhibits(me)
  const finalDecision = me.quests?.decisions[8]
  return (
    <>
      <div className="qHead">
        <strong>{me.name}의 전시실</strong>
        <small>{complete} / 8점 복원</small>
      </div>
      <p>
        {finalDecision
          ? episodes[8].endings[finalDecision - 1]
          : complete === 8
            ? '여덟 명의 기증자와 한 명의 수장원. 이제 사슬 늪의 Mahoraga를 만나 마지막 기록을 남기세요.'
            : '전시품을 복원할 때마다 유리장에 다음 이야기가 드러납니다.'}
      </p>
      <div className="qGallery">
        {areas.map((a, i) => {
          const shown = hasExhibit(me, i),
            badge = progress(me, i).boss
          return (
            <button key={a.name} onClick={() => open(i)} className={shown ? 'qLit' : ''}>
              <strong>
                {shown ? <Disc3 /> : <LockKeyhole />}
                {a.exhibit}
              </strong>
              {shown ? <p>{a.story}</p> : <small>{a.name} 의뢰 보기</small>}
              {badge && (
                <span>
                  <Trophy />
                  {a.title}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </>
  )
}

export default function Expedition({
  view,
  send,
  close,
  travel,
  initialNpc,
  gallery,
  initialArea,
  meet,
}: Props) {
  const me = view.me
  const [tab, change] = useState(gallery ? 2 : initialNpc != null ? 1 : 0)
  const [area, pick] = useState(() => {
    if (initialArea !== undefined) return initialArea
    const here = areaIndex(me.zone)
    if (here >= 0) return here
    const ready = areas.findIndex((_, i) => progress(me, i).ready)
    return ready >= 0
      ? ready
      : Math.max(
          0,
          areas.findIndex((_, i) => !hasExhibit(me, i)),
        )
  })
  const [npc, choose] = useState(
    () =>
      initialNpc ??
      Math.max(
        0,
        episodes.findIndex((_, i) => namedReady(me, i)),
      ),
  )
  const go = (zone: number) => {
    if (travel) return travel(zone)
    if (
      areaIndex(zone) >= 2 &&
      !window.confirm('이곳은 자유 PvP 지역입니다. 먼저 공격하면 범죄와 현상금이 적용됩니다. 이동할까요?')
    )
      return
    send({ type: 'travel', zone })
    close()
  }
  const props = { me, send, go }
  const stories = episodes.filter((_, i) => !!me.quests?.decisions[i]).length
  return (
    <div className="expedition">
      <h2>의뢰 수첩</h2>
      <div className="qTabs">
        {tabs.map(({ name, icon: Icon }, i) => (
          <button key={name} aria-pressed={tab === i} onClick={() => change(i)}>
            <Icon />
            {name}
          </button>
        ))}
      </div>
      {tab === 2 ? (
        <>
          <Exhibit view={view} send={send} />
          <Gallery
            me={me}
            open={(i) => {
              pick(i)
              change(0)
            }}
          />
        </>
      ) : (
        <div className="qBody">
          <div className="qIndex">
            <small>{tab === 0 ? '전시품 ' + countExhibits(me) + ' / 8' : '외전 ' + stories + ' / 9'}</small>
            {tab === 0
              ? areas.map((a, i) => {
                  const s = progress(me, i)
                  return (
                    <button key={a.name} aria-pressed={area === i} onClick={() => pick(i)}>
                      <span>0{i + 1}</span>
                      {a.name}
                      {s.ready || s.sideReady ? <b>◆</b> : s.displayed && <Check />}
                    </button>
                  )
                })
              : episodes.map((ep, i) => (
                  <button key={ep.title} aria-pressed={npc === i} onClick={() => choose(i)}>
                    {npcs[i].name}
                    {namedReady(me, i) ? <b>◆</b> : !!me.quests?.decisions[i] && <Check />}
                  </button>
                ))}
          </div>
          <div className="qPanel">
            {tab === 0 ? (
              <Region index={area} {...props} />
            ) : (
              <>
                {meet && (
                  <button className="qClaim" onClick={() => meet(npc)}>
                    {npcs[npc].name}
                    {me.zone === npcs[npc].zone ? ' · 대화하기' : ' 만나러 가기'}
                    <ArrowUpRight />
                  </button>
                )}
                <Story key={npc} index={npc} {...props} />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
