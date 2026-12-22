import { Access } from './Access'
import { readFrame } from '../shared/stream'
import { useState, useEffect, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { Creator, type Hero } from './Creator'
import '@fontsource-variable/noto-sans-kr'
import '@fontsource-variable/noto-serif-kr'
import '@fontsource/cinzel/latin-600.css'
import './style.css'
import type { Cmd, View } from '../shared/protocol'
const Game = lazy(() => import('./Game'))
const saved = 'wodm.active'
function App() {
  const [id, pick] = useState(''),
    [heroes, setRoster] = useState<Hero[]>([]),
    [error, fail] = useState(''),
    [data, read] = useState<View>(),
    [online, count] = useState(0),
    [username, user] = useState(''),
    [legacy, old] = useState(0),
    [ready, init] = useState(false)
  const [socket, connect] = useState<WebSocket>()
  useEffect(() => {
    fetch('/api/roster')
      .then((res) => res.json())
      .then((d) => {
        count(d.online)
        if (!d.username) return old(d.legacyCount || 0)
        user(d.username)
        setRoster(d.heroes)
        const last = sessionStorage.getItem(saved)
        if (last && d.heroes.some((h: Hero) => h.id === last)) pick(last)
      })
      .catch(() => fail('월드에 접속하지 못했습니다. 새로고침해 주세요.'))
      .finally(() => init(true))
  }, [])
  function quit() {
    if (data) {
      setRoster((heroes) =>
        heroes.map((h) =>
          h.id === data.me.id
            ? {
                ...h,
                level: data.me.level,
                plus: data.me.plus,
                dye: data.me.dye,
                outfit: data.players.find((p) => p.id === h.id)?.outfit,
              }
            : h,
        ),
      )
      void fetch('/api/health')
        .then((r) => r.json())
        .then((d) => count(d.online))
        .catch(() => {})
    }
    sessionStorage.removeItem(saved)
    pick('')
    read(undefined)
    connect(undefined)
    fail('')
  }
  useEffect(() => {
    if (!id) return
    let dead = false,
      ws: WebSocket,
      timer: number,
      attempt = 0
    function open() {
      let previous: View | undefined
      ws = new WebSocket(
        (location.protocol === 'https:' ? 'wss://' : 'ws://') +
          location.host +
          '/ws?stream=2&id=' +
          encodeURIComponent(id),
      )
      ws.onopen = () => {
        if (dead) return
        sessionStorage.setItem(saved, id)
        connect(ws)
      }
      ws.onmessage = (e) => {
        if (!dead) {
          previous = readFrame(previous, e.data)
          read(previous)
          attempt = 0
          fail('')
        }
      }
      ws.onclose = (e) => {
        if (dead) return
        if (e.code === 4002) {
          quit()
          location.reload()
          return
        }
        if (e.code === 4001 || ++attempt >= 6) {
          quit()
          fail(e.code === 4001 ? '다른 창에서 접속했습니다.' : '월드 연결이 끊겼습니다. 다시 접속하세요.')
          return
        }
        fail('월드에 다시 연결하는 중…')
        timer = window.setTimeout(open, Math.min(5000, attempt * 750))
      }
    }
    open()
    return () => {
      dead = true
      clearTimeout(timer)
      ws.close()
    }
  }, [id])
  function send(c: Cmd) {
    if (socket?.readyState === 1) socket.send(JSON.stringify(c))
  }
  if (ready && !username) return <Access legacy={legacy} online={online} error={error} />
  if (ready && !id)
    return (
      <Creator
        username={username}
        heroes={heroes}
        online={online}
        issue={error}
        join={pick}
        add={(h) => setRoster((l) => l.concat(h))}
      />
    )
  const loader = (
    <main className="load">
      <div>
        <img className="bootLogo" src="/olddos.png" alt="도스박물관" /> {error || '박물관을 여는 중…'}
        {id && <button onClick={quit}>돌아가기</button>}
      </div>
    </main>
  )
  if (!data) return loader
  return (
    <Suspense fallback={loader}>
      <Game view={data} send={send} quit={quit} />
      {error && <div className="offline">{error}</div>}
    </Suspense>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
