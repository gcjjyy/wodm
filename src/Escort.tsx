import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { escortDistance, escortSeconds, escortWindow, maxEscortFee } from '../shared/escort'
import type { Cmd, View } from '../shared/protocol'
import { More } from './Window'
import './escort.css'

export function EscortStatus({ view, open }: { view: View; open: () => void }) {
  const { me, escort: c } = view
  if (!c && !me.carrying) return null
  const progress = c?.active ? Math.min(c.nearSeconds, escortSeconds) + '/' + escortSeconds + '초' : ''
  return (
    <button className="escortStatus glass" onClick={open} data-ready={!!c?.eligible}>
      <ShieldCheck />
      {!c
        ? '호위 의뢰'
        : c.active
          ? c.eligible
            ? '호위 · 검수 가능'
            : '동행 ' + progress
          : c.guard === me.id
            ? '호위 요청 · ' + c.fee + ' Cr'
            : '호위 수락 대기'}
    </button>
  )
}

export default function Escort({
  view,
  send,
  close,
}: {
  view: View
  send: (cmd: Cmd) => void
  close: () => void
}) {
  const { me, escort: c } = view
  const [guard, choose] = useState('')
  const [price, setPrice] = useState('50')
  const fee = Number(price)
  const candidates = view.players
    .filter((q) => q.id !== me.id && q.hp > 0 && !q.carrying)
    .map((q) => ({ id: q.id, name: q.name, distance: Math.hypot(me.x - q.x, me.z - q.z) }))
    .filter((q) => q.distance <= escortDistance)
  const chosen = candidates.find((q) => q.id === guard)
  const allowed = Number.isSafeInteger(fee) && fee >= 1 && fee <= Math.min(maxEscortFee, me.credits)
  const isGuard = c?.guard === me.id
  const left = c ? Math.max(0, Math.ceil((c.expires - view.now) / 1000)) : 0
  const notice = view.messages.at(-1)
  const hire = () => {
    if (chosen && allowed) send({ type: 'escort', op: 'offer', guard: chosen.id, fee })
  }
  return (
    <section className="escorts">
      {c ? (
        <>
          <div className="esPaper">
            <div>
              <b>{c.active ? '호위 진행 중' : isGuard ? '새 호위 요청' : '수락 대기 중'}</b>
              <small>
                {Math.floor(left / 60)}분 {left % 60}초 남음
              </small>
            </div>
            <div>
              <span>운반자</span>
              <strong>{c.carrierName}</strong>
            </div>
            <div>
              <span>호위자</span>
              <strong>{c.guardName}</strong>
            </div>
            <div>
              <span>맡긴 호위비</span>
              <b>{c.fee} 크레딧</b>
            </div>
            <div>
              <span>상대와 거리</span>
              <strong className={c.distance > escortDistance ? 'esWarn' : ''}>
                {Math.ceil(c.distance)}m
              </strong>
            </div>
            {c.active && (
              <>
                <div>
                  <span>최근 {escortWindow}초간 동행</span>
                  <b>
                    {c.nearSeconds}초 / 목표 {escortSeconds}초
                  </b>
                </div>
                <progress
                  value={Math.min(c.nearSeconds, escortSeconds)}
                  max={escortSeconds}
                  aria-label="동행 시간"
                />
              </>
            )}
          </div>
          {c.active ? (
            <p className={c.eligible ? 'esOk' : 'esWarn'}>
              {c.eligible
                ? '지금 남쪽 검수대에 반납하면 호위비가 지급됩니다.'
                : '지금 반납하면 호위비가 운반자에게 돌아갑니다.'}
            </p>
          ) : (
            c.distance > escortDistance && (
              <p className="esWarn">두 사람이 {escortDistance}m 안에 있어야 수락할 수 있습니다.</p>
            )
          )}
          <div className="esActions">
            {(!c.active || isGuard) && (
              <button onClick={() => send({ type: 'escort', op: 'cancel', id: c.id })}>
                {c.active ? '호위 포기 및 환불' : isGuard ? '거절' : '요청 취소'}
              </button>
            )}
            {isGuard && !c.active ? (
              <button
                className="esPrimary"
                disabled={!left || c.distance > escortDistance}
                onClick={() => send({ type: 'escort', op: 'accept', id: c.id })}
              >
                호위 수락
              </button>
            ) : (
              <button className="esPrimary" onClick={close}>
                현장으로
              </button>
            )}
          </div>
        </>
      ) : me.zone !== 3 || !me.carrying ? (
        <div className="esPaper">
          <b>사슬 늪에서 디스켓을 옮기는 일입니다</b>
          <ol className="steps">
            <li>사슬 늪 북쪽에서 청색 디스켓을 줍습니다.</li>
            <li>근처 사람에게 호위를 부탁합니다. 호위비는 직접 정합니다.</li>
            <li>함께 남쪽 검수대까지 걸어가 반납하면 호위비가 전달됩니다.</li>
          </ol>
          <p>호위를 맡고 싶다면 디스켓을 든 사람 근처에서 요청을 기다리세요.</p>
        </div>
      ) : (
        <>
          <b>내 주변 호위자 선택 · {escortDistance}m 이내</b>
          <div className="esRoster">
            {candidates.map((q) => (
              <button key={q.id} aria-pressed={q.id === guard} onClick={() => choose(q.id)}>
                {q.name}
                <span>{Math.ceil(q.distance)}m</span>
              </button>
            ))}
            {!candidates.length && <p>주변에 호위를 요청할 플레이어가 없습니다.</p>}
          </div>
          <label>
            호위비 · 보유 {me.credits} 크레딧
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={maxEscortFee}
              step={1}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
          {!allowed && (
            <small className="esWarn">보유액 안에서 1~{maxEscortFee} 크레딧을 정수로 입력하세요.</small>
          )}
          <button className="esPrimary" disabled={!allowed || !chosen} onClick={hire}>
            {chosen
              ? chosen.name + ' 님에게 의뢰' + (allowed ? ' · ' + fee + ' 맡기기' : '')
              : '호위자를 선택하세요'}
          </button>
        </>
      )}
      <More label="호위비 지급 규칙">
        <small className="esRules">
          요청 시 호위비를 맡깁니다. 60초 안에 수락하면 15분간 계약이 유지됩니다. 검수 직전 {escortWindow}초
          중 {escortSeconds}초 이상 {escortDistance}m 안에서 동행하고 검수할 때도 곁에 있어야 지급됩니다.
        </small>
        <small className="esRules">
          사망, 접속 종료, 지역 이탈, 디스켓 분실, 계약 만료 또는 서로 공격하면 운반자에게 전액 환불됩니다.
          호위자가 운반자를 공격하면 범죄로 처리됩니다.
        </small>
      </More>
      {notice?.startsWith('[호위]') && (
        <div role="status" className="esNotice">
          {notice.slice(4)}
        </div>
      )}
    </section>
  )
}
