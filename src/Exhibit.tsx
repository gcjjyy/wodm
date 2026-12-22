import { More } from './Window'
import { Landmark } from 'lucide-react'
import { routes, voteLimit } from '../shared/exhibit'
import type { Cmd, View } from '../shared/protocol'
import './exhibit.css'

export default function Exhibit({ view, send }: { view: View; send: (cmd: Cmd) => void }) {
  const { me, ballot: b } = view
  const route = routes[b.active]
  const left = Math.max(0, voteLimit - b.donations)
  const blocked = !me.exhibit
    ? '먼저 부팅등을 전시하세요.'
    : me.zone !== 0
      ? '중앙홀에서 기증할 수 있습니다.'
      : me.ore < 1
        ? '광석이 필요합니다.'
        : ''
  const closing = new Date(b.endsAt + 9 * 3600000).toISOString().slice(5, 10).replace('-', '/')
  const total = b.votes.reduce((a, n) => a + n, 0)
  const vote = (index: number) => send({ type: 'vote', index, rev: b.rev })
  return (
    <section className="exBallot">
      <div className="exLead">
        <strong>
          <Landmark />
          다음 주에 열릴 길 투표
        </strong>
        <small>다음 집계 {closing} 월요일 05시 · 한국 시간</small>
      </div>
      <div className="exCurrent">
        <b>이번 주 · {route.name}</b>
        <span>{route.place} 및 연결 던전 사냥 경험치 +10%</span>
      </div>
      <div className="exLead">
        <b>어느 길을 열까요?</b>
        <small>
          남은 표 {left} / {voteLimit} · 광석 {me.ore}개
        </small>
      </div>
      {routes.map((r, i) => (
        <div className="exRoute" key={r.name}>
          <div>
            <strong>{r.name}</strong>
            <small>{r.place}</small>
            <div className="exMeter">
              <i style={{ width: (total ? (100 * b.votes[i]) / total : 0) + '%' }} />
            </div>
          </div>
          <b>{b.votes[i]}표</b>
          {left > 0 && (
            <button disabled={!!blocked} onClick={() => vote(i)} aria-label={r.name + ' 투표 · 광석 1개'}>
              투표 · 광석 1
            </button>
          )}
        </div>
      ))}
      <More label="투표 규칙">
        <p>
          광석 1개당 1표, 계정당 매주 3표까지입니다. 동률이면 가장 오래 닫힌 길을 열고, 투표가 없으면 순서대로
          엽니다.
        </p>
      </More>
      {blocked && <div className="exWarn">{blocked}</div>}
      <div className="exLead">
        <b>이번 주 기증 명판</b>
        <small>내 계정 기증 {b.donations}개</small>
      </div>
      <div className="exHonors">
        {b.honors.length ? (
          b.honors.map(({ name, count }) => (
            <span key={name}>
              {name} · {count}개
            </span>
          ))
        ) : (
          <small>이번 주 첫 기증자를 기다립니다.</small>
        )}
      </div>
      {left === 0 && (
        <button disabled={!!blocked} onClick={() => vote(b.active)}>
          명판에만 광석 1개 기증 · 추가 투표 없음
        </button>
      )}
    </section>
  )
}
