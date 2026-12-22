import { useRef, useState, type KeyboardEvent } from 'react'
import { CornerDownLeft, Terminal } from 'lucide-react'
import { chapters, type Action } from './guide'
import { isPvP, paths, zones } from '../shared/catalog'
import { areas, hasExhibit, bit } from '../shared/expedition'
import { catalogue, gearSlots, mats } from '../shared/gear'
import { items, itemKeys, itemCount } from '../shared/market'
import type { Cmd, View } from '../shared/protocol'
import './dos.css'

type Props = { view: View; act: (a: Action) => void; send: (c: Cmd) => void; close: () => void }
const examples = [
  ['DIR 금선', '가방 검색'],
  ['MAP 사슬 늪', '지도 검색'],
  ['TYPE 03', '전시 기록'],
  ['PARTY 모집', '모집 글'],
  ['COPY 부팅등', '기록판 등록'],
  ['HELP 선공', '전투 규칙'],
]
const tidy = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ')
const key = (s: string) => tidy(s).replaceAll(' ', '').toUpperCase()
const zoneType = (z: number) => (z === 17 ? '공성전' : isPvP(z) ? 'PvP 가능' : '보호 지역')
const noResult = <p>일치하는 항목이 없습니다. 검색어 없이 명령만 입력하면 전체 목록을 볼 수 있습니다.</p>

export default function Dos({ view, act, send, close }: Props) {
  const b = view.me
  const [input, setInput] = useState('')
  const [history, setHistory] = useState<string[]>([])
  const [cursor, seek] = useState(-1)
  const [region, select] = useState(b.zone)
  const [post, write] = useState('')
  const command = useRef<HTMLInputElement>(null)
  const composing = useRef(false)
  const line = history[0] ?? 'HELP'
  const [verb, ...tokens] = line.split(' ')
  const arg = tokens.join(' ')
  const query = key(arg)
  const run = (value: string) => {
    const text = tidy(value).replace(/^\/\s*/, '')
    if (!text || composing.current) return
    setHistory((prev) => [text, ...prev].slice(0, 20))
    setInput('')
    seek(-1)
    command.current?.focus()
  }
  const press = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || composing.current || e.keyCode === 229) return
    if (e.key === 'Enter') {
      e.preventDefault()
      run(input)
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      const n = Math.min(history.length - 1, Math.max(-1, cursor + (e.key === 'ArrowUp' ? 1 : -1)))
      seek(n)
      setInput(history[n] ?? '')
    }
  }
  const dir = () => {
    const rows: [string, string, number][] = []
    for (const item of itemKeys) rows.push(['가방', items[item], itemCount(b, item)])
    mats.forEach((mat, i) => {
      rows.push(['재료', mat, b.gear?.stock[i] ?? 0])
      if (b.gear?.vault[i]) rows.push(['창고', mat, b.gear.vault[i]])
    })
    for (const piece of b.gear?.items ?? []) {
      const title = catalogue[piece.spec]?.name
      if (title)
        rows.push([
          piece.stored ? '창고' : piece.slot == null ? '장비' : '착용',
          title + ' +' + piece.plus,
          1,
        ])
    }
    const shown = rows.filter(([, name, n]) => (query ? key(name).includes(query) : n > 0))
    const slots = gearSlots(b)
    return (
      <>
        <p>
          가방 {slots.bag}/{slots.capacity} · 창고 {slots.storage}/80 · {b.credits.toLocaleString('ko-KR')} Cr
        </p>
        {!shown.length
          ? noResult
          : shown.map(([source, name, n], i) => (
              <div className="dos-entry" key={i}>
                <small>{source}</small>
                <b>{name}</b>
                <em>{n}개</em>
              </div>
            ))}
        <button onClick={() => act('gear')}>장비와 재료</button>{' '}
        <button onClick={() => act('bag')}>가방 열기</button>
      </>
    )
  }
  const map = () => {
    const matches = zones
      .map((name, i) => ({ name, i }))
      .filter(({ name, i }) => key(name).includes(query) || paths[i].includes(query) || String(i) === query)
    return (
      <>
        {!matches.length
          ? noResult
          : matches.map(({ name, i }) => (
              <section key={i}>
                <strong>{name}</strong> · {zoneType(i)} <small>{paths[i]}</small>
                {i === 3 && (
                  <p>북쪽 나루 (0, −15) → 남쪽 검수대 (0, 15). 운반 중에는 이동 단말이 잠깁니다.</p>
                )}
                {i >= 1 && i <= 8 && <p>입구 (0, 10) · 지하 {zones[i + 8]} · 출구 중앙홀</p>}
                {i >= 9 && i <= 16 && <p>지상 {zones[i - 8]} · 출구 중앙홀</p>}
                <button disabled={b.zone === i} onClick={() => act(`go:${i}`)}>
                  {b.zone === i ? '현재 위치' : name + ' 이동'}
                </button>
              </section>
            ))}
        <button onClick={() => act('map')}>전체 지도</button>{' '}
        {b.zone !== 0 && <button onClick={() => act('go:0')}>중앙홀 귀환</button>}
      </>
    )
  }
  const record = (copy: boolean) => {
    const matches = areas
      .map((area, i) => ({ area, i }))
      .filter(
        ({ area, i }) =>
          !query ||
          key(area.exhibit).includes(query) ||
          key(area.name).includes(query) ||
          chapters[i][1] === query ||
          query === String(i + 1) ||
          query === '0' + (i + 1),
      )
    if (!matches.length) return noResult
    if (matches.length > 1)
      return matches.map(({ area, i }) => (
        <button className="dos-entry" key={i} onClick={() => run((copy ? 'COPY ' : 'TYPE ') + area.exhibit)}>
          <small>0{i + 1}</small>
          {area.exhibit}
          <em>{chapters[i][1]}</em>
        </button>
      ))
    const { area, i } = matches[0],
      s = b.season,
      n = s?.fragments[i] ?? 0
    const done = bit(s?.prints, i)
    if (copy)
      return (
        <>
          <p>
            복제 작업대 · {area.exhibit} → {area.name} 기록판
          </p>
          <section>
            <div className="dos-entry">
              <span>귀속 기록편</span>
              <em>{n} / 5장</em>
            </div>
            <p>
              지역 기록판 등록 · 안료 +1 · 평판 +10
              <br />
              원본 전시품은 보존됩니다. 지역마다 한 번만 등록할 수 있습니다.
            </p>
            <p>
              {area.name}의 {area.mobs[0]} 사냥으로 기록편을 모으세요.
            </p>
            {done ? (
              <strong>등록 완료</strong>
            ) : b.zone !== 0 ? (
              <button onClick={() => act('go:0')}>중앙홀 이동</button>
            ) : (
              <button disabled={n < 5} onClick={() => send({ type: 'season', op: 'print', index: i })}>
                기록편 5장으로 등록
              </button>
            )}
          </section>
          <button onClick={() => act('season')}>시즌 달력과 도감</button>
        </>
      )
    return (
      <>
        <p>
          0{i + 1} · {chapters[i][1]} · {area.exhibit}
        </p>
        <strong>{chapters[i][0]}</strong>
        <p>{chapters[i][2]}</p>
        {hasExhibit(b, i) ? <section>{area.story}</section> : <p>원본 등록 후에 뒷면이 공개됩니다.</p>}
        <button onClick={() => act('journal')}>의뢰 수첩</button>{' '}
        <button onClick={() => run('COPY ' + area.exhibit)}>복제 정보</button>
      </>
    )
  }
  const party = () => {
    if (query && query !== '모집') return <p>PARTY 모집을 입력해 게시판을 확인하세요.</p>
    const own = view.desk.posts.find((p) => p.id === b.id)
    return (
      <>
        <p>파티 모집 게시판 · 15분간 공개</p>
        <select aria-label="모집 지역" value={region} onChange={(e) => select(+e.target.value)}>
          {zones.map((name, i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
        </select>
        <input
          aria-label="모집 문구"
          placeholder="함께할 동료에게 한마디"
          maxLength={90}
          value={post}
          onChange={(e) => write(e.target.value)}
        />
        <button
          disabled={!post.trim() || view.desk.muted > view.now}
          onClick={() => send({ type: 'field', op: 'post', index: region, text: post.trim() })}
        >
          {own ? '모집 글 갱신' : '모집 글 게시'}
        </button>{' '}
        <button onClick={() => act('board')}>게시판 열기</button>
        {view.desk.posts.slice(0, 6).map((p) => (
          <section key={p.id}>
            <strong>
              {zones[p.zone]} · {p.name}
            </strong>
            <p>{p.text}</p>
            {p.id === b.id ? (
              <button onClick={() => send({ type: 'field', op: 'unlist' })}>내 글 내리기</button>
            ) : (
              <button onClick={() => send({ type: 'field', op: 'follow', id: p.id })}>참가 요청</button>
            )}
          </section>
        ))}
      </>
    )
  }
  const help = () => {
    if (query === '선공' || query === 'PVP')
      return (
        <>
          <p>
            {zones[b.zone]} · {zoneType(b.zone)} · 내 범죄 {b.crime ?? 0} · 현상금 {b.bounty ?? 0} Cr
          </p>
          {isPvP(b.zone) ? (
            <>
              <p>
                일반 시민을 먼저 공격하면 범죄 +10, 불법 처치 시 +40입니다. 범죄 50부터 수배됩니다. PvP 직후
                15초 동안 지역을 이동할 수 없습니다.
              </p>
              <p>
                사망 시 일반 사냥은 경험치 최대 1%와 내구도 3, PvP 피격은 내구도 1이 줄어듭니다. 수배·적대
                상태라면 경험치 최대 2%와 내구도 5를 잃습니다. 50레벨부터 경험치는 줄지 않습니다.
              </p>
            </>
          ) : (
            <p>
              {b.zone === 17
                ? '성채에서는 적대 길드와 전투할 수 있습니다.'
                : '이 지역에서는 일반 선공이 제한됩니다.'}{' '}
              사망해도 경험치와 내구도는 줄지 않습니다.
            </p>
          )}
          {b.field?.lastLoss && <p>최근 손실 · {b.field.lastLoss}</p>}
          <button onClick={() => act('help')}>조작 도움말</button>
        </>
      )
    return (
      <>
        <p>예시를 누르거나 아래에 명령을 입력하세요.</p>
        {examples.map(([cmd, label]) => (
          <button className="dos-entry" key={cmd} onClick={() => run(cmd)}>
            <b>{cmd}</b>
            <em>{label}</em>
          </button>
        ))}
      </>
    )
  }
  function result() {
    switch (verb.toUpperCase()) {
      case 'DIR':
        return dir()
      case 'MAP':
        return map()
      case 'TYPE':
        return record(false)
      case 'PARTY':
        return party()
      case 'COPY':
        return record(true)
      case 'HELP':
        return help()
      default:
        return (
          <>
            <p>등록되지 않은 명령입니다.</p>
            <button onClick={() => run('HELP')}>명령 목록</button>
          </>
        )
    }
  }
  return (
    <div
      className="dos-terminal"
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape' && !e.nativeEvent.isComposing && !composing.current && e.keyCode !== 229)
          close()
      }}
    >
      <header>
        <Terminal />
        <h2>DOS 명령창</h2>
        <small>WODM</small>
      </header>
      <nav>
        {examples.map(([cmd]) => {
          const name = cmd.split(' ')[0]
          return (
            <button key={name} aria-pressed={name === verb.toUpperCase()} onClick={() => run(name)}>
              {name}
            </button>
          )
        })}
      </nav>
      <div className="dos-output" key={line}>
        <code>
          {paths[b.zone]}&gt; {line}
        </code>
        {result()}
      </div>
      <div className="dos-input">
        <label htmlFor="dos-command">{paths[b.zone]}&gt;</label>
        <input
          autoFocus
          spellCheck={false}
          id="dos-command"
          aria-label="DOS 명령"
          autoComplete="off"
          value={input}
          maxLength={90}
          onChange={(e) => {
            setInput(e.target.value)
            seek(-1)
          }}
          onCompositionStart={() => (composing.current = true)}
          onCompositionEnd={() => (composing.current = false)}
          onKeyDown={press}
          placeholder="HELP"
        />
        <button aria-label="명령 실행" onClick={() => run(input)}>
          <CornerDownLeft />
        </button>
      </div>
      <footer>↑ ↓ 이전 명령　 Enter 실행　 Esc 닫기</footer>
    </div>
  )
}
