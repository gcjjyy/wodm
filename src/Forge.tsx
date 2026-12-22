import { useEffect, useRef, useState } from 'react'
import { Anvil, ShieldAlert, Wrench } from 'lucide-react'
import { forgeTable, repairCost, type ForgeCmd } from '../shared/forge'
import type { View } from '../shared/protocol'
import './forge.css'

type Props = { view: View; send: (command: ForgeCmd) => void }

/** A repeat key or accidental double click cannot start the next action. */
function ForgeControls({
  command,
  send,
  hold,
  blocked,
}: {
  command: ForgeCmd
  send: Props['send']
  hold: boolean
  blocked: string
}) {
  const [confirm, setConfirm] = useState(false)
  const [holding, setHolding] = useState(false)
  const [pending, setPending] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const stop = () => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
    setHolding(false)
  }
  useEffect(() => {
    window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', stop)
    return () => {
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', stop)
      if (timer.current !== null) clearTimeout(timer.current)
    }
  }, [])
  useEffect(() => {
    if (!pending) return
    const timeout = setTimeout(() => setPending(false), 3000)
    return () => clearTimeout(timeout)
  }, [pending])
  const apply = () => {
    if (pending || blocked || !confirm) return
    stop()
    setPending(true)
    setConfirm(false)
    send(command)
  }
  const start = () => {
    if (timer.current !== null || pending || blocked || !confirm) return
    setHolding(true)
    timer.current = setTimeout(apply, 1000)
  }
  const action = command.type === 'repair' ? '수리' : '+' + command.step + ' 강화'
  if (!confirm || pending || blocked)
    return (
      <button
        type="button"
        className="forgeAction"
        disabled={!!blocked || pending}
        onClick={() => setConfirm(true)}
      >
        {pending ? '결과 확인 중…' : blocked || action + ' 준비'}
      </button>
    )
  return (
    <div className="forgeConfirm">
      <button type="button" className="cancelForge" onClick={() => setConfirm(false)}>
        취소
      </button>
      {hold ? (
        <button
          type="button"
          className={'commitForge holdForge' + (holding ? ' charging' : '')}
          onPointerDown={(e) => {
            if (e.button === 0 && e.isPrimary) start()
          }}
          onPointerUp={stop}
          onPointerLeave={stop}
          onPointerCancel={stop}
          onBlur={stop}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.code === 'Enter' || e.code === 'Space') {
              e.preventDefault()
              if (!e.repeat) start()
            }
          }}
          onKeyUp={(e) => {
            if (e.code === 'Enter' || e.code === 'Space') stop()
          }}
        >
          {action} · 1초간 누르기
        </button>
      ) : (
        <button type="button" className="commitForge" onClick={apply}>
          비용을 내고 {action}
        </button>
      )}
    </div>
  )
}

export default function Forge({ view, send }: Props) {
  const { me } = view
  if (me.plus < 3) return null
  if (me.plus >= 8 && !me.broken)
    return (
      <div className="forgePane forgeMax">
        <Anvil size={17} />
        최대 강화 +8 · 무기 위력 +24%
      </div>
    )
  const repair = !!me.broken
  const step = repair ? 4 : me.plus + 1
  const rule = forgeTable[step]!
  const { ore, credits } = repair ? repairCost : { ore: step, credits: rule.credits }
  const rev = me.forgeRevision ?? 0
  const command: ForgeCmd = repair ? { type: 'repair', rev } : { type: 'forge', step, rev }
  const blocked =
    me.zone !== 0
      ? '중앙홀에서 이용 가능'
      : me.hp <= 0
        ? '부활 후 이용 가능'
        : me.ore < ore || me.credits < credits
          ? '광석 또는 크레딧 부족'
          : ''
  const history = view.messages.at(-1)
  const risk = !repair && (rule.crack > 0 || rule.destroy > 0)
  return (
    <section className="forgePane" aria-label="피시키드의 강화대">
      <div className="forgeTop">
        {repair ? <Wrench size={17} /> : <Anvil size={17} />}
        <strong>{repair ? '균열 수리 → +4' : '무기 +' + me.plus + ' → +' + step}</strong>
        <span>
          광석 {ore}개 · {credits.toLocaleString('ko-KR')} Cr
        </span>
      </div>
      <div className="forgeStats">
        강화 효과 {repair ? 0 : me.plus * 3}% → +{step * 3}%
      </div>
      {repair ? (
        <div className="forgeNote">
          수리하면 +4로 복구됩니다. 균열이 있는 동안 강화 효과와 추가 강화가 중단됩니다.
        </div>
      ) : (
        <>
          <div className="forgeRates">
            <span>성공 {rule.success}%</span>
            {rule.keep > 0 && <span>유지 {rule.keep}%</span>}
            {rule.lower > 0 && (
              <span>
                +{me.plus - 1} 하락 {rule.lower}%
              </span>
            )}
            {rule.crack > 0 && <b>균열 {rule.crack}%</b>}
            {rule.destroy > 0 && <b>파괴 {rule.destroy}%</b>}
          </div>
          <div className="forgeNote">
            {risk && <ShieldAlert size={15} />}
            <span>
              {rule.destroy
                ? '파괴되면 +0 기본 무기로 교체됩니다. '
                : rule.crack
                  ? '균열 시 강화 효과가 사라집니다. 수리 비용은 광석 2개와 600 Cr이며 +4로 복구됩니다. '
                  : ''}
              실패해도 비용은 소모됩니다.
            </span>
          </div>
        </>
      )}
      <ForgeControls
        key={[me.id, rev, step, repair, me.ore, me.credits, blocked].join(':')}
        command={command}
        send={send}
        blocked={blocked}
        hold={!repair && rule.destroy > 0}
      />
      {history?.startsWith('피시키드 ·') && (
        <div className="forgeResult" role="status">
          {history}
        </div>
      )}
    </section>
  )
}
