import { dispatches, mailOpen } from '../shared/outbox'
import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import {
  ArrowRight,
  Check,
  ChevronRight,
  MessageCircle,
  BookOpen,
  CornerUpLeft,
  Disc3,
  Star,
  LockKeyhole,
} from 'lucide-react'
import { villager, civicRole, actor, animate } from './actors'
import { renderer, fit, dispose, sun } from './visual'
import { chapters, conversation, residents, guide, type Action } from './guide'
import { Portrait } from './Creator'
import { npcs, zones, isPvP } from '../shared/catalog'
import { areas, countExhibits, hasExhibit, episodes, namedReady, progress } from '../shared/expedition'
import type { Cmd, View } from '../shared/protocol'
import './speech.css'
export type Controls = { view: View; send: (c: Cmd) => void; act: (a: Action) => void }
function Speaker({ index }: { index: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const c = ref.current!,
      { race, job } = residents[index]
    let gl: T.WebGLRenderer
    try {
      gl = renderer(c, true)
    } catch {
      return
    }
    const scene = new T.Scene(),
      role = civicRole(index),
      person = role === undefined ? actor(race, job) : villager(role)
    const camera = new T.PerspectiveCamera(35, 1, 0.05, 10)
    const scale = person.getObjectByName('body')?.scale.y ?? 1
    camera.position.set(0.15, 1.56 * scale, 1.98 * scale)
    camera.lookAt(0, 1.42 * scale, 0)
    person.rotation.y = 0.43
    scene.add(
      person,
      new T.HemisphereLight(0xdbeeff, 0x967460, 1.65),
      sun(0xffdcaa, 3.7, 3, 5, 4),
      sun(0x79ffe3, 4, -4, 1, -2),
    )
    const clean = fit(c, camera, gl)
    let frame = 0
    function draw(t: number) {
      frame = requestAnimationFrame(draw)
      if (document.hidden) return
      animate(person, t / 1000, false, false, false)
      gl.render(scene, camera)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      dispose(scene)
      clean()
    }
  }, [index])
  return <div ref={ref} className="speaker" aria-hidden="true" />
}
export function Dialogue({ index: i, view, act, send }: Controls & { index: number }) {
  const [part, set] = useState<'hello' | 'question' | 'personal'>('hello')
  const [handed, hand] = useState(false)
  const m = view.me,
    npc = npcs[i],
    data = residents[i],
    ep = episodes[i]
  const { speech, options } = conversation(i, view)
  const answer = m.quests?.decisions[i] || 0,
    personal = part === 'personal'
  const granted = handed && m.exhibit
  const speak = personal
    ? answer
      ? ep.endings[answer - 1]
      : ep.line
    : part === 'question'
      ? data.reply
      : granted
        ? '들리나? 자료실에 첫 답장이 왔어. 여울이라는 사람이야. 부팅등 유리에 찍힌 도장은 피시키드가 일하던 작업장의 것이네.'
        : speech
  const ready = namedReady(m, i)
  return (
    <section className="dialogue">
      <Speaker index={i} />
      <div className="lines">
        <header>
          <h2>{npc.name}</h2>
          <span>{npc.role}</span>
        </header>
        <p className="npc-speech" aria-live="polite">
          {i === 0 && part === 'hello' && !granted && !m.exhibit
            ? ['', '정비반에서 왔군. 판독등부터 살펴보게. ', '기록반이지? 사라진 이름을 찾아주게. '][
                Number(m.look?.[4] ?? 0)
              ]
            : ''}
          {speak}
        </p>
        {granted && !personal && (
          <div className="grant" role="status">
            <Check /> 부팅등 전시 완료　+150 Cr · 광석 +3
          </div>
        )}
        {i === 0 && !m.exhibit && !personal && (
          <div className="lineQuest">
            <Disc3 />
            부팅등 복원 <span>{Math.min(3, m.kills)}/3 · 보상 150 Cr</span>
          </div>
        )}
        <div className="choices">
          {personal ? (
            <>
              {answer ? (
                <div className="grant">
                  <Check /> {ep.options[answer - 1]} · 기록됨
                </div>
              ) : ready ? (
                <>
                  <small>한 번만 선택할 수 있어요 · 보상은 붉은 앰풀 3병</small>
                  {ep.options.map((o, k) => (
                    <button
                      key={o}
                      onClick={() => send({ type: 'quest', op: 'choice', index: i, choice: k })}
                    >
                      {o}
                      <ArrowRight />
                    </button>
                  ))}
                </>
              ) : (
                <div className="lineQuest">
                  <LockKeyhole /> {ep.requires} 후 선택 가능
                </div>
              )}
            </>
          ) : (
            <>
              {dispatches[m.mail?.step ?? 0]?.npc === i && mailOpen(m, m.mail?.step ?? 0) && (
                <button className="mail" onClick={() => act('outbox')}>
                  <Disc3 />
                  편지 의뢰 · {dispatches[m.mail?.step ?? 0].title}
                  <ArrowRight />
                </button>
              )}
              {options.map(([title, action], idx) => (
                <button
                  key={title}
                  className={idx === 0 ? 'chosen' : action === 'story' ? 'mail' : ''}
                  onClick={() => {
                    if (action === 'exhibit') {
                      hand(true)
                      set('hello')
                    }
                    act(action)
                  }}
                >
                  {action === 'story' && granted ? '여울의 첫 편지 읽기' : title}
                  <ArrowRight />
                </button>
              ))}
              {part === 'hello' && (
                <button onClick={() => set('question')}>
                  <MessageCircle />
                  {data.question}
                  <ChevronRight />
                </button>
              )}
              {part === 'hello' && (
                <button onClick={() => set('personal')}>
                  <BookOpen />
                  {ep.title}
                  <small>{answer ? '완료' : ready ? '답하기' : ep.requires}</small>
                </button>
              )}
            </>
          )}
          {part !== 'hello' && (
            <button onClick={() => set('hello')}>
              <CornerUpLeft />
              다른 이야기
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

export function People({ view: v, act }: Controls) {
  const m = v.me
  return (
    <>
      <div className="people">
        {npcs
          .map((n, i) => ({ n, i }))
          .sort((a, b) => Number(b.n.zone === m.zone) - Number(a.n.zone === m.zone))
          .map(({ n, i }) => {
            const here = n.zone === m.zone
            return (
              <button key={n.name} onClick={() => act(`npc:${i}`)}>
                <i className="peopleFace">
                  <Portrait race={residents[i].race} />
                </i>
                <span>
                  <strong>
                    {residents[i].work} {namedReady(m, i) && <Star />}
                  </strong>
                  <small>
                    {n.role} {n.name}
                  </small>
                </span>
                <span className={here ? 'near' : isPvP(n.zone) ? 'danger' : ''}>
                  {here ? '대화하기' : zones[n.zone] + (isPvP(n.zone) ? ' (PvP)' : '')}
                  <ChevronRight />
                </span>
              </button>
            )
          })}
      </div>
      {m.zone === 0 && (
        <>
          <h3>마을에서 할 수 있는 일</h3>
          <div className="districts">
            {(
              [
                ['서쪽 장터', '물약 구매', 'shop'],
                ['서쪽 장터', '시간 노점', 'booth'],
                ['박물관 광장', '전시와 기증', 'gallery'],
                ['동쪽 공방', '장비와 창고', 'gear'],
              ] as const
            ).map(([area, label, a]) => (
              <button key={a} onClick={() => act(a)}>
                {label}
                <small>{area}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </>
  )
}

// The sender is revealed only when their physical evidence is on display.
const letters = [
  [
    '여울',
    '컴퓨터를 켠 날부터 매일 불이 한 번씩 깜박입니다. 저녁 다섯 시에 그쪽에서도 켜 두시면, 제가 퇴근길에 답장을 보낼게요.',
  ],
  [
    '가람',
    '집에선 전화 좀 쓰자고 다들 성화예요. 그래서 작업장 불을 끄고 남아서, 끊어진 데부터 다시 올렸어요. 뒤의 세 자리는 제 전화번호예요.',
  ],
  [
    '도하',
    '비 오는 날마다 길이 달라져요. 그래서 지도를 소리로 만들어 봤어요. 길을 잃으면 귀를 기울여요. 마지막은 한 박 쉬고요.',
  ],
  ['은재', '여덟 번째 소리는 들어 보셨나요? 다음 사람이 말을 꺼낼 때까지 녹음기를 끄지 않고 기다렸어요.'],
  [
    '다온',
    '제가 뭘 잘못했나 봐요. 여덟 사람이 전부 README.TXT로 보냈는데 압축을 푸니까 제 글 하나만 남았어요. 원본은 아직 갖고 계시죠?',
  ],
  [
    '지호',
    '덮어쓴 자리에도 옛 자국이 있어요. 고장 난 거울처럼 기울여 보면 읽을 수 있습니다. 두 분의 일기는 한 줄씩 번갈아 읽어 주세요.',
  ],
  [
    '서린',
    '그날 저녁 저는 올렸고 다른 분은 받았어요. 우리 둘 다 마지막 줄에 같은 문장을 적었더군요. “다음 분께도 복사해 주세요.”',
  ],
  [
    '채운',
    '이름을 적는 칸이 하나라서 여덟 명이 돌려 가며 썼습니다. 맨 아래는 이 디스켓을 다시 읽어 줄 사람 자리예요. 지금 읽고 계신 그분이요.',
  ],
]
export function Archive({ view: v, act, initial }: Controls & { initial?: number }) {
  const m = v.me,
    [index, pick] = useState(initial ?? Math.max(0, guide(v).chapter))
  const done = hasExhibit(m, index),
    s = progress(m, index),
    a = areas[index]
  const [title, file, intro] = chapters[index]
  const go: Action = !s.unlocked
    ? 'journal'
    : s.ready
      ? m.zone
        ? 'go:0'
        : index === 0
          ? 'npc:0'
          : `register:${index}`
      : !s.fieldDone
        ? m.zone === index + 1
          ? 'hunt'
          : `go:${index + 1}`
        : m.zone === index + 9
          ? `clue:${index}`
          : `go:${index + 9}`
  const verb = !s.unlocked
    ? '먼저 일곱 전시품 찾기'
    : s.ready
      ? m.zone
        ? '중앙홀로 귀환'
        : a.exhibit + ' 전시하기'
      : !s.fieldDone
        ? m.zone === index + 1
          ? '가까운 적 공격'
          : a.name + ' 출발'
        : m.zone === index + 9
          ? '단서 조사'
          : a.dungeon + ' 입장'
  return (
    <section className="archive">
      <div className="archiveTabs">
        {areas.map((r, i) => (
          <button
            key={r.name}
            aria-label={i + 1 + '장 ' + chapters[i][0]}
            aria-pressed={i === index}
            onClick={() => pick(i)}
          >
            {hasExhibit(m, i) ? <Check /> : <b>{i + 1}</b>}
            <span>{chapters[i][0]}</span>
          </button>
        ))}
      </div>
      <div className="archivePage">
        <small>
          {index + 1}장 · {file}　/　{a.name}
        </small>
        <h3>{title}</h3>
        <p>{intro}</p>
        {done ? (
          <>
            <blockquote>
              <b>보낸 이　{letters[index][0]}</b>
              {letters[index][1]}
            </blockquote>
            <p>{a.story}</p>
          </>
        ) : (
          <div className="unread">
            <LockKeyhole />
            {a.exhibit} 전시 후 편지가 열립니다.
          </div>
        )}
        {done ? (
          index === 7 ? (
            <button className="gold" onClick={() => act('trial')}>
              삭제국 재판 <ArrowRight />
            </button>
          ) : (
            <button className="gold" onClick={() => pick(index + 1)}>
              다음 장 · {chapters[index + 1][0]}
              <ArrowRight />
            </button>
          )
        ) : (
          <button className="gold" onClick={() => act(go)}>
            {verb}
            <ArrowRight />
          </button>
        )}
        <button className="mailLink" onClick={() => act('outbox')}>
          편지 의뢰 {m.mail?.step ?? 0}/9 <ArrowRight />
        </button>
        <small className="archiveCount">찾은 편지 {countExhibits(m)} / 8</small>
      </div>
    </section>
  )
}
