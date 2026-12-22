import { useState, useEffect, useRef, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, Trash2, LogOut } from 'lucide-react'
import './access.css'
import type { Hero } from './Creator'

async function post(path: string, body: object) {
  const res = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || '요청을 처리하지 못했습니다.')
}
function refresh() {
  sessionStorage.removeItem('wodm.active')
  location.reload()
}
export function Logout() {
  return (
    <button
      type="button"
      className="signOut"
      onClick={() =>
        post('logout', {})
          .then(refresh)
          .catch(() => alert('로그아웃에 실패했습니다. 다시 시도하세요.'))
      }
    >
      <LogOut size={15} />
      로그아웃
    </button>
  )
}
export function Access({ legacy, online, error }: { legacy: number; online: number; error: string }) {
  const [register, toggle] = useState(legacy > 0),
    [notice, set] = useState(''),
    [busy, wait] = useState(false),
    [visible, show] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = new FormData(e.currentTarget)
    const password = form.get('password')
    if (register && password !== form.get('repeat')) return set('비밀번호가 일치하지 않습니다.')
    wait(true)
    set('')
    try {
      await post(register ? 'register' : 'login', { username: form.get('username'), password })
      refresh()
    } catch (e) {
      set(e instanceof TypeError ? '서버 연결을 확인하세요.' : (e as Error).message)
      wait(false)
    }
  }
  return (
    <main className="access">
      <header>
        <img src="/olddos.png" alt="도스박물관" />
        <h1>
          World <i>of</i> DOS
        </h1>
        <div>MUSEUM</div>
      </header>
      <section>
        <small>{error ? '연결 확인 중' : '●  월드 운영 중　·　' + online + '명 접속'}</small>
        <h2>{register ? '회원가입' : '로그인'}</h2>
        {legacy > 0 && (
          <p className="oldRoster">
            이 브라우저에 캐릭터 {legacy}명이 있습니다. 회원가입하면 새 계정에 모두 연결됩니다.
          </p>
        )}
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button onClick={refresh}>다시 연결</button>
          </>
        ) : (
          <form key={String(register)} onSubmit={submit}>
            <label>
              아이디
              <input
                name="username"
                required
                autoComplete="username"
                minLength={3}
                maxLength={20}
                placeholder={register ? '한글, 영문, 숫자, 밑줄 3~20자' : '아이디 입력'}
              />
            </label>
            <label>
              비밀번호
              <span>
                <input
                  name="password"
                  type={visible ? 'text' : 'password'}
                  required
                  autoComplete={register ? 'new-password' : 'current-password'}
                  minLength={10}
                  maxLength={128}
                  placeholder={register ? '10~128자' : '비밀번호 입력'}
                />
                <button
                  type="button"
                  aria-label={visible ? '비밀번호 숨기기' : '비밀번호 보기'}
                  onClick={() => show(!visible)}
                >
                  {visible ? <EyeOff /> : <Eye />}
                </button>
              </span>
            </label>
            {register && (
              <label>
                비밀번호 확인
                <input
                  type={visible ? 'text' : 'password'}
                  name="repeat"
                  required
                  autoComplete="new-password"
                  maxLength={128}
                  placeholder="비밀번호 다시 입력"
                />
              </label>
            )}
            {notice && <p role="alert">{notice}</p>}
            <button className="accessGo" disabled={busy}>
              {busy ? '연결 중…' : register ? '가입하고 시작하기' : '로그인'} <ArrowRight size={17} />
            </button>
            <footer>
              {register ? '이미 계정이 있나요?' : '처음 방문하셨나요?'}{' '}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  toggle(!register)
                  set('')
                  show(false)
                }}
              >
                {register ? '로그인' : '회원가입'}
              </button>
            </footer>
          </form>
        )}
      </section>
    </main>
  )
}
export function RemoveHero({ hero, close }: { hero: Hero; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [name, change] = useState(''),
    [error, set] = useState(''),
    [busy, wait] = useState(false)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || name !== hero.name) return
    wait(true)
    try {
      await post('delete', { id: hero.id, name })
      refresh()
    } catch (e) {
      set((e as Error).message)
      wait(false)
    }
  }
  return (
    <dialog
      onClose={close}
      className="erase"
      aria-labelledby="erase-title"
      ref={ref}
      onCancel={(e) => {
        if (busy) e.preventDefault()
      }}
    >
      <form onSubmit={submit}>
        <h2 id="erase-title">
          <Trash2 size={20} /> 캐릭터 삭제
        </h2>
        <p>
          <strong>{hero.name}</strong>의 장비와 진행 기록이 사라집니다. 삭제는 되돌릴 수 없으며 기존 복구
          코드도 만료됩니다.
        </p>
        <label>
          삭제할 캐릭터 이름을 입력하세요
          <input
            autoFocus
            autoComplete="off"
            value={name}
            placeholder={hero.name}
            onChange={(e) => change(e.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" disabled={busy} onClick={() => ref.current?.close()}>
            취소
          </button>
          <button disabled={busy || name !== hero.name}>영구 삭제</button>
        </footer>
      </form>
    </dialog>
  )
}
