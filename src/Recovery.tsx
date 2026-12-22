import { Copy, Eye, EyeOff, KeyRound, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import './recovery.css'

export function Recovery({ count, disabled }: { count: number; disabled: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        className="recovery-trigger"
        type="button"
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <KeyRound aria-hidden="true" />
        {count ? '복구 코드' : '캐릭터 이전'}
      </button>
      {open && <RecoveryDialog count={count} close={() => setOpen(false)} />}
    </>
  )
}

function RecoveryDialog({ count, close }: { count: number; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const output = useRef<HTMLElement>(null)
  const [input, setInput] = useState('')
  const [visible, show] = useState(false)
  const [issued, setIssued] = useState('')
  const [restored, setRestored] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const issuing = count > 0
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || issued || restored) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        redirect: 'error',
        body: JSON.stringify(issuing ? { op: 'issue' } : { op: 'restore', code: input.trim() }),
      })
      const data = await res.json()
      if (!res.ok) return setError(data.error || '복구 코드 요청을 다시 확인해 주세요.')
      if (issuing && typeof data.code === 'string') setIssued(data.code)
      else if (!issuing && data.restored) {
        setInput('')
        setRestored(true)
      } else setError('응답을 확인할 수 없습니다. 새로고침해 주세요.')
    } catch {
      setError('서버 응답이 없습니다. 연결을 확인하고 새로고침해 주세요.')
    } finally {
      setBusy(false)
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(issued)
      setNotice('복사했습니다. 안전한 곳에 따로 저장하세요.')
    } catch {
      if (output.current) window.getSelection()?.selectAllChildren(output.current)
      setNotice('자동 복사를 사용할 수 없습니다. 코드를 직접 복사해 주세요.')
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="recovery-title"
      className="window recovery"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy && !issued && !restored) close()
      }}
    >
      <h2 id="recovery-title">
        <KeyRound aria-hidden="true" />
        {restored ? '캐릭터 이전 완료' : issuing ? '복구 코드' : '캐릭터 이전'}
      </h2>
      {!issued && !restored && (
        <button className="exit" type="button" aria-label="닫기" disabled={busy} onClick={close}>
          <X />
        </button>
      )}
      {issued ? (
        <>
          <p>
            코드는 <strong>지금 한 번만</strong> 보입니다. 이 코드로 캐릭터 전체를 옮길 수 있으니 다른
            사람에게 알려 주지 마세요.
          </p>
          <div className="recovery-output">
            <code ref={output}>{issued}</code>
          </div>
          <button className="recovery-copy" type="button" onClick={copy}>
            <Copy />
            코드 복사
          </button>
          <p role="status">{notice || '복구할 때 한 번만 사용할 수 있습니다.'}</p>
          <button type="button" className="gold" onClick={close}>
            보관 완료
          </button>
        </>
      ) : restored ? (
        <>
          <p>캐릭터와 진행 기록을 이 계정로 옮겼습니다. 기존 계정에서는 캐릭터가 사라집니다.</p>
          <p>
            사용한 코드는 만료되었습니다. 다음 복구를 대비하려면 캐릭터 선택 화면에서 새 코드를 발급받으세요.
          </p>
          <button type="button" className="gold" onClick={() => window.location.reload()}>
            캐릭터 확인
          </button>
        </>
      ) : (
        <form autoComplete="off" onSubmit={submit}>
          {issuing ? (
            <>
              <p>
                다른 계정으로 <strong>캐릭터 {count}명과 진행 기록</strong>을 모두 옮길 수 있습니다.
              </p>
              <p>
                캐릭터가 없는 계정에서 <strong>캐릭터 이전</strong>를 눌러 사용하세요. 새 코드를 발급받으면
                이전 코드는 바로 만료됩니다.
              </p>
            </>
          ) : (
            <>
              <p>
                기존 계정의 캐릭터 선택 화면에서 발급받은 코드를 입력하세요. 캐릭터를 모두 옮기면 이전 계정은
                비게 됩니다.
              </p>
              <label htmlFor="recovery-input">복구 코드 입력</label>
              <div className="recovery-input">
                <input
                  id="recovery-input"
                  type={visible ? 'text' : 'password'}
                  placeholder="코드 붙여넣기"
                  maxLength={72}
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value)
                    setError('')
                  }}
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  required
                  disabled={busy}
                />
                <button
                  type="button"
                  aria-label={visible ? '코드 숨기기' : '코드 보기'}
                  onClick={() => show(!visible)}
                >
                  {visible ? <EyeOff /> : <Eye />}
                </button>
              </div>
              <p>미리 발급받은 일회용 코드가 있어야 복구할 수 있습니다.</p>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="gold" disabled={busy || (!issuing && !input.trim())}>
            {busy ? '처리 중' : issuing ? '복구 코드 발급' : '캐릭터 이전하기'}
          </button>
        </form>
      )}
    </dialog>
  )
}
