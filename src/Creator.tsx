import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import {
  Lock,
  Shield,
  Crosshair,
  WandSparkles,
  HeartPlus,
  Swords,
  Axe,
  Music2,
  Cog,
  Skull,
  Feather,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Dice5,
  CircleHelp,
  X,
  Check,
  Plus,
  Heart,
  Droplets,
} from 'lucide-react'
import { jobs, races, racial, trained, classChoices } from '../shared/catalog'
import { actor, animate } from './actors'
import { dyes, dyeColors } from '../shared/field'
import './look.css'
import { Logout, RemoveHero } from './Access'
import { Recovery } from './Recovery'
import { chime, fit, sun, dispose, renderer, toggleSound, hasSound } from './visual'
export const emblems = [Shield, Crosshair, WandSparkles, HeartPlus, Swords, Axe, Music2, Cog, Skull, Feather]
export interface Hero {
  look?: string
  dye?: number
  outfit?: string
  level?: number
  plus?: number
  id: string
  name: string
  race: number
  job: number
}
export function Portrait({ race }: { race: number }) {
  return (
    <i
      className="portrait"
      style={{ backgroundPosition: ((race % 4) * 100) / 3 + '% ' + Math.floor(race / 4) * 100 + '%' }}
    />
  )
}
export function Volume() {
  const [on, set] = useState(hasSound)
  return (
    <button
      type="button"
      className="round"
      aria-label={on ? '소리 끄기' : '소리 켜기'}
      onClick={() => set(toggleSound())}
    >
      {on ? <Volume2 /> : <VolumeX />}
    </button>
  )
}
function HeroView({
  race,
  job,
  dye,
  look,
  outfit,
}: {
  race: number
  job: number
  look?: string
  dye?: number
  outfit?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const turn = useRef(-0.19)
  const prev = useRef<number | null>(null)
  const scene = useRef(new T.Scene())
  const figure = useRef<T.Group | null>(null)
  useEffect(() => {
    const c = ref.current!,
      sc = scene.current
    let engine: T.WebGLRenderer
    try {
      engine = renderer(c, true)
    } catch {
      c.textContent = '3D 미리보기를 사용하려면 브라우저의 그래픽 가속을 켜 주세요.'
      return
    }
    const cam = new T.PerspectiveCamera(45, 1, 0.05, 40)
    cam.position.set(0, 1.25, 4.25)
    cam.lookAt(0, 0.86, 0)
    const clean = fit(c, cam, engine)
    sc.add(
      new T.HemisphereLight(0xe1f5ff, 0x887b63, 1.46),
      sun(0xffdeb0, 3.65, -3, 5, 4),
      sun(0x6ffff5, 4, 2, 2, -3),
      sun(0xff953c, 2, -3, 0.3, -1),
    )
    let angle = turn.current,
      frame = 0
    const tick = (t: number) => {
      frame = requestAnimationFrame(tick)
      if (document.hidden) return
      if (figure.current) {
        animate(figure.current, t * 0.001, false, false, false)
        angle += (turn.current - angle) * 0.18
        figure.current.rotation.y = angle
      }
      engine.render(sc, cam)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      clean()
      dispose(sc)
    }
  }, [])
  useEffect(() => {
    const model = actor(race, job, dye === undefined ? undefined : dyeColors[dye], outfit, look)
    figure.current = model
    scene.current.add(model)
    turn.current = -0.19
    return () => {
      dispose(model)
      figure.current = null
    }
  }, [race, job, dye, look, outfit])
  return (
    <>
      <div className="hero-shadow" />
      <div
        className="hero"
        ref={ref}
        onPointerDown={(e) => {
          prev.current = e.clientX
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (prev.current != null) {
            turn.current += (e.clientX - prev.current) * 0.013
            prev.current = e.clientX
          }
        }}
        onLostPointerCapture={() => (prev.current = null)}
      />
      <div className="turn">
        {[-1, 1].map((v) => (
          <button
            type="button"
            key={v}
            aria-label={v < 0 ? '왼쪽 회전' : '오른쪽 회전'}
            onClick={() => {
              turn.current += v * 0.72
              chime(330)
            }}
          >
            {v < 0 ? <ChevronLeft /> : <ChevronRight />}
          </button>
        ))}
      </div>
    </>
  )
}
const rnd = (items: string[]) => items[Math.floor(Math.random() * items.length)]
export function Creator({
  username,
  heroes,
  join,
  add,
  online,
  issue,
}: {
  username: string
  heroes: Hero[]
  join: (id: string) => void
  add: (h: Hero) => void
  online: number
  issue: string
}) {
  const [styling, style] = useState(false)
  const [look, setLook] = useState('000000')
  const [details, D] = useState(false)
  const [guide, showGuide] = useState(false)
  const [selected, select] = useState(heroes.length ? 0 : -1)
  const [deleting, erase] = useState(0)
  const slot = heroes[selected]
  const [race, R] = useState(0),
    [job, J] = useState(0),
    [name, N] = useState(''),
    [help, H] = useState(false),
    [busy, B] = useState(false),
    [err, E] = useState('')
  const a = slot?.race ?? race,
    b = slot?.job ?? job
  const r = races[a],
    j = jobs[b],
    level = slot?.level ?? 1,
    plus = slot?.plus ?? 0
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (slot) {
      chime(262)
      return join(slot.id)
    }
    if (!/^[가-힣a-zA-Z0-9]{2,12}$/.test(name.trim()))
      return E('한글, 영문, 숫자 2~12자로 이름을 지어 주세요.')
    B(true)
    try {
      const resp = await fetch('/api/roster', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, race, job, look }),
      })
      const data = await resp.json()
      if (!resp.ok) return E(data.error || '다시 시도하세요.')
      add(data)
      chime(262)
      join(data.id)
    } catch {
      E('서버 연결을 확인해 주세요.')
    } finally {
      B(false)
    }
  }
  return (
    <div className="creator">
      {slot && deleting > 0 && <RemoveHero key={deleting} hero={slot} close={() => erase(0)} />}
      <div className="scenery">
        <div className="stage" />
        <div className="logo" aria-label="월드오브도스박물관">
          <img src="/olddos.png" alt="도스박물관" />
          <strong>
            World <i>of</i> DOS
          </strong>
          <span>MUSEUM</span>
        </div>
        <div className="toggles">
          <Recovery count={heroes.length} disabled={busy} />
          <Volume />
          <button type="button" className="round" aria-label="도움말" onClick={() => H(true)}>
            <CircleHelp />
          </button>
        </div>
        <HeroView
          race={a}
          job={b}
          look={slot ? slot.look : look}
          dye={slot ? slot.dye : +look[5] ? +look[5] - 1 : undefined}
          outfit={slot?.outfit}
        />
        <div className="summary">
          <div className="classCaption">
            <span />
            {r.name} <b>◆</b> Lv. {level}
            <span />
          </div>
          <h1>{slot ? slot.name : j.name}</h1>
          <p>{slot ? r.name + ' · ' + j.name + '　무기 +' + plus : j.desc}</p>
          <div className="numbers">
            {(
              [
                ['생명력', r.hp + j.hp + 16 * (level - 1), Heart],
                ['마나', r.mp + j.mp + 2 * (level - 1), Droplets],
                ['공격력', Math.floor((r.power + j.power + 3 * (level - 1)) * (1 + 0.03 * plus)), Swords],
                ['방어력', r.armor + j.armor + 2 * (level - 1), Shield],
              ] as const
            ).map(([l, n, I]) => (
              <span key={l}>
                <I />
                {l} <strong>{n}</strong>
              </span>
            ))}
          </div>
        </div>
      </div>
      <aside className="rightPane">
        <form className="creatorPanel" onSubmit={submit}>
          <div className="accountBar">
            <span>{username}</span>
            <Logout />
          </div>
          <div className="formation">
            <b />✦<b />
          </div>
          <h2>{slot ? '캐릭터 선택' : '새 캐릭터 만들기'}</h2>
          {heroes.length > 0 && (
            <div className="saved">
              {heroes.map((h, i) => (
                <button key={h.id} type="button" onClick={() => select(i)} aria-pressed={i === selected}>
                  <strong>{h.name}</strong>
                  <small>
                    Lv.{h.level ?? 1} {jobs[h.job].name}
                  </small>
                </button>
              ))}
              {heroes.length < 3 && (
                <button type="button" onClick={() => select(-1)} aria-pressed={!slot}>
                  <Plus size={14} />새 캐릭터
                </button>
              )}
            </div>
          )}
          {slot && (
            <button className="eraseOpen" type="button" onClick={() => erase((n) => n + 1)}>
              캐릭터 삭제
            </button>
          )}
          {!slot ? (
            <>
              <div className="part">
                <h3>
                  1. 종족 고르기
                  <button type="button" className="skillsPeek" onClick={() => showGuide(true)}>
                    종족별 직업표 <ChevronRight />
                  </button>
                </h3>
                <div className="races">
                  {races.map((r, i) => (
                    <button
                      type="button"
                      key={r.name}
                      aria-pressed={i === a}
                      onClick={() => {
                        R(i)
                        if (!trained(i, job)) J(classChoices[i][0])
                        E('')
                        chime(320 + i * 32)
                      }}
                    >
                      <Portrait race={i} />
                      <span>{r.name}</span>
                      {a === i && (
                        <em>
                          <Check />
                        </em>
                      )}
                    </button>
                  ))}
                </div>
                <div className="trait">
                  <b>{r.trait}</b>
                  <span>{r.desc}</span>
                </div>
              </div>
              <div className="part">
                <h3>
                  2. 직업 고르기 <small aria-live="polite">{classChoices[a].length} / 10</small>
                  <button type="button" className="skillsPeek" onClick={() => D(true)}>
                    기술 미리보기 <ChevronRight />
                  </button>
                </h3>
                <div
                  className="jobs"
                  role="group"
                  aria-label={r.name + ' 선택 가능 직업 ' + classChoices[a].length + '개'}
                >
                  {jobs.map((j, i) => {
                    const I = emblems[i],
                      locked = !trained(a, i)
                    const note = locked
                      ? r.name +
                        ' 선택 불가 · 가능 종족 ' +
                        races
                          .filter((_, n) => trained(n, i))
                          .map((v) => v.name)
                          .join(', ')
                      : j.desc
                    return (
                      <button
                        type="button"
                        key={j.name}
                        title={note}
                        aria-label={j.name}
                        disabled={locked}
                        aria-pressed={i === b}
                        onClick={() => {
                          J(i)
                          chime(420 + i * 30)
                        }}
                      >
                        <I />
                        {j.name}
                        {locked && <Lock className="sealed" />}
                      </button>
                    )
                  })}
                </div>
                <div className="trait job-role" role="status">
                  <b>{j.name}</b>
                  <span>{j.desc}</span>
                </div>
              </div>
              <div className="part namePart">
                <h3>
                  <label htmlFor="name">3. 이름 짓기</label>
                  <button
                    type="button"
                    className="lookButton"
                    onClick={() => style(!styling)}
                    aria-expanded={styling}
                  >
                    {styling ? '꾸미기 닫기' : '얼굴 · 옷 꾸미기'}
                  </button>
                </h3>
                {styling && (
                  <div className="lookGrid">
                    {[
                      ['얼굴', '기본', '보안경', '복면'],
                      ['머리', '기본', '흑단 장발', '은빛 갈기'],
                      ['체형', '균형', '늘씬', '건장'],
                      ['효과음', '기본', '저음', '고음'],
                      ['근무조', '순찰반', '정비반', '기록반'],
                      ['망토', '직업색', ...dyes],
                    ].map(([title, ...opts], i) => (
                      <label key={title}>
                        {title}
                        <select
                          value={look[i]}
                          onChange={(e) => {
                            const value = e.target.value
                            setLook(look.slice(0, i) + value + look.slice(i + 1))
                            if (i === 3) chime([140, 95, 208][+value])
                          }}
                        >
                          {opts.map((l, j) => (
                            <option key={l} value={j}>
                              {l}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                )}
                <div className="name">
                  <input
                    id="name"
                    name="name"
                    value={name}
                    onChange={(e) => {
                      N(e.target.value)
                      E('')
                    }}
                    maxLength={12}
                    placeholder="이름을 입력하세요 (2~12자)"
                    autoComplete="off"
                  />
                  <button
                    aria-label="무작위 이름"
                    title="무작위 이름"
                    type="button"
                    onClick={() => {
                      N(
                        rnd([
                          '검은',
                          '달빛',
                          '새벽',
                          '푸른',
                          '유리',
                          '잿빛',
                          '녹슨',
                          '불꽃',
                          '은빛',
                          '어둠의',
                        ]) +
                          rnd([
                            '사자',
                            '까마귀',
                            '순례자',
                            '섬광',
                            '문지기',
                            '고래',
                            '용',
                            '그림자',
                            '방패',
                          ]) +
                          Math.floor(Math.random() * 90 + 10),
                      )
                      E('')
                      chime(750)
                    }}
                  >
                    <Dice5 />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="charinfo">
              <h3>
                {j.name} <small>{r.trait}</small>
              </h3>
              <p>{r.desc}</p>
              <Skills job={b} />
            </div>
          )}
          <div className="confirm">
            {(err || issue) && (
              <p className="warn" role="alert">
                {err || issue}
              </p>
            )}
            <button type="submit" className="gold" disabled={busy}>
              {busy ? '연결 중' : slot ? '이어하기' : '박물관 입장'} <ChevronRight />
            </button>
            <div className="server">
              <i /> 월드 01 <span>·</span> {online}명 접속 중 <small>계정에 자동 저장</small>
            </div>
          </div>
        </form>
      </aside>
      {guide && (
        <div className="veil" onClick={() => showGuide(false)}>
          <div
            className="window careerGuide"
            role="dialog"
            aria-label="종족별 직업표"
            onClick={(e) => e.stopPropagation()}
          >
            <button className="exit" aria-label="닫기" onClick={() => showGuide(false)}>
              <X />
            </button>
            <h2>종족별 직업표</h2>
            <p>원하는 조합을 누르면 두 항목이 함께 선택됩니다.</p>
            <div className="careerRows">
              {races.map((race, i) => (
                <div key={race.name} className="careerRow">
                  <strong>
                    <Portrait race={i} />
                    {race.name}
                  </strong>
                  <div>
                    {classChoices[i].map((index) => (
                      <button
                        type="button"
                        key={index}
                        aria-pressed={i === a && index === b}
                        aria-label={race.name + ' ' + jobs[index].name}
                        onClick={() => {
                          R(i)
                          J(index)
                          showGuide(false)
                          E('')
                          chime(360)
                        }}
                      >
                        {jobs[index].name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {details && (
        <div className="veil" onClick={() => D(false)}>
          <div
            className="window careerGuide"
            role="dialog"
            aria-label="기술 미리보기"
            onClick={(e) => e.stopPropagation()}
          >
            <button className="exit" aria-label="닫기" onClick={() => D(false)}>
              <X />
            </button>
            <h2>{j.name}의 기술</h2>
            <Skills job={b} />
            <h3>
              {r.name} 전용 기술 · {racial[a][0]}
            </h3>
            <p>{racial[a][1]} · 재사용 40초</p>
          </div>
        </div>
      )}
      {help && (
        <div className="veil" onClick={() => H(false)}>
          <div
            className="window careerGuide"
            role="dialog"
            aria-label="도움말"
            onClick={(e) => e.stopPropagation()}
          >
            <button className="exit" aria-label="닫기" onClick={() => H(false)}>
              <X />
            </button>
            <h2>캐릭터 만들기 안내</h2>
            <div className="startGuide">
              <section>
                <h3>종족</h3>
                <p>기본 체력과 공격력을 정합니다. 종족마다 고를 수 있는 직업이 다릅니다.</p>
              </section>
              <section>
                <h3>직업</h3>
                <p>무기와 기술을 정합니다. 자물쇠가 걸린 직업은 다른 종족으로 고를 수 있습니다.</p>
              </section>
              <section>
                <h3>캐릭터 보관</h3>
                <p>계정마다 세 명까지 만들 수 있습니다. 다른 기기에서도 같은 아이디로 이어서 합니다.</p>
              </section>
              <section>
                <h3>미리보기</h3>
                <p>왼쪽 캐릭터를 드래그하면 돌려 볼 수 있습니다.</p>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
export function Skills({ job }: { job: number }) {
  return (
    <div className="list">
      {jobs[job].skills.map((s) => (
        <div key={s.name}>
          <strong>
            Lv.{s.level}　{s.name}
          </strong>
          <small>
            {s.desc} · MP {s.mp} · {s.cd}초
          </small>
        </div>
      ))}
    </div>
  )
}
