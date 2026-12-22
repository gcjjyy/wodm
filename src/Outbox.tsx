import { useState } from 'react'
import { npcs, zones } from '../shared/catalog'
import { areas } from '../shared/expedition'
import { blankMail, dispatches, endings, mailOpen, mailReward } from '../shared/outbox'
import type { Controls } from './Dialogue'

export function Outbox({ view, send, act }: Controls) {
  const b = view.me,
    s = b.mail ?? blankMail(),
    [selected, select] = useState<number>()
  const i = selected ?? Math.min(s.step, 8),
    d = dispatches[i],
    npc = npcs[d.npc]
  const done = i < s.step,
    unlocked = mailOpen(b, i)
  const here = b.zone === npc.zone
  const link = (
    <button className="gold" onClick={() => act(`npc:${d.npc}`)}>
      {zones[npc.zone]} · {npc.name} 만나기
    </button>
  )
  const action = (op: 'accept' | 'report') => send({ type: 'mail', step: i, op })
  const choose = (op: 'decode' | 'send', choice: number) => send({ type: 'mail', step: i, op, choice })
  return (
    <section className="archive outbox">
      <div className="archiveTabs">
        {dispatches.map((entry, j) => (
          <button
            key={j}
            aria-label={entry.title}
            aria-pressed={i === j}
            disabled={j > s.step}
            onClick={() => select(j === s.step ? undefined : j)}
          >
            <b>{j < s.step ? '✓' : j + 1}</b>
            <span>{entry.title}</span>
          </button>
        ))}
      </div>
      <div className="archivePage">
        <small>
          {npc.name} · {npc.role}　/　{zones[npc.zone]}
        </small>
        <h3>
          {i + 1}. {d.title}
        </h3>
        {!unlocked ? (
          <>
            <p>
              {i === 8
                ? '삭제국 재판의 첫 판결을 마치세요.'
                : areas[i].exhibit + ' 전시를 마치면 의뢰가 열립니다.'}
            </p>
            <button className="gold" onClick={() => act(i === 8 ? 'trial' : 'story')}>
              {i === 8 ? '재판 열기' : '전시 이야기 보기'}
            </button>
          </>
        ) : (
          <>
            <blockquote>
              <b>{npc.name}</b>
              {d.line}
            </blockquote>
            {done ? (
              <>
                <p>{i === 8 ? endings[s.ending!][1] : d.reply}</p>
                <small>{i === 8 ? b.name + ' · ' + endings[s.ending!][0] + ' 발송 완료' : '보고 완료'}</small>
                {i < 8 && (
                  <button className="gold" onClick={() => select(i + 1 === s.step ? undefined : i + 1)}>
                    다음 기록
                  </button>
                )}
              </>
            ) : i === 8 ? (
              !here ? (
                link
              ) : (
                <div className="choices">
                  <small>발송 후 변경할 수 없습니다.</small>
                  {endings.map(([label], j) => (
                    <button key={j} onClick={() => choose('send', j)}>
                      {label} 보내기
                    </button>
                  ))}
                </div>
              )
            ) : !s.active ? (
              !here ? (
                link
              ) : (
                <button className="gold" onClick={() => action('accept')}>
                  의뢰 수락 · {zones[d.zone]}에서 적 {d.goal}마리 처치
                </button>
              )
            ) : s.decoded ? (
              !here ? (
                link
              ) : (
                <>
                  <p>{d.reply}</p>
                  <button className="gold" onClick={() => action('report')}>
                    {npc.name}에게 보고하고 보상 받기
                  </button>
                </>
              )
            ) : b.zone !== d.zone ? (
              <button className="gold" onClick={() => act(`go:${d.zone}`)}>
                {zones[d.zone]} 출발 · {s.hits}/{d.goal}
              </button>
            ) : s.hits < d.goal ? (
              <button className="gold" onClick={() => act('hunt')}>
                가까운 적 공격 · {s.hits}/{d.goal}
              </button>
            ) : (
              <div className="choices">
                <p>{d.clue}</p>
                {d.options.map((label, j) => (
                  <button key={j} onClick={() => choose('decode', j)}>
                    {label}
                  </button>
                ))}
                {s.miss && <small role="status">기록 불일치 · 다시 골라 보세요. 비용은 없습니다.</small>}
              </div>
            )}
            <small className="archiveCount">
              {done ? '지급 완료' : '보상'} · {mailReward(i)} Cr ·{' '}
              {i === 8 ? '최종 보존고 원본 1개' : areas[i].name + ' 복원 조각 2개'}
            </small>
          </>
        )}
        {i > 0 && (
          <details>
            <summary>이전 보고서 읽기</summary>
            {dispatches.slice(0, i).map((e) => (
              <p key={e.title}>
                {npcs[e.npc].name}　{e.reply}
              </p>
            ))}
          </details>
        )}
      </div>
    </section>
  )
}
