import { useState } from 'react'
import { Archive, BookOpen, HandCoins, Mail } from 'lucide-react'
import type { View, Cmd } from '../shared/protocol'
import {
  canUse,
  catalogue,
  grades,
  mats,
  optionText,
  pieceStats,
  slotNames,
  type Piece,
} from '../shared/gear'
import { jobs } from '../shared/catalog'
import { lendable, officer, vaultLimit, type VaultCmd } from '../shared/guildVault'
import { useFresh } from './Window'
import './gear.css'

const stamp = (at: number) => new Date(at + 9 * 3600000).toISOString().slice(5, 16).replace('T', ' ')
const icons = [HandCoins, Archive, Mail, BookOpen]
function Description({ piece: i }: { piece: Piece }) {
  const d = catalogue[i.spec],
    stats = pieceStats(i)
  return (
    <>
      <div className="gearLine">
        <b>
          {d.name}
          {i.plus ? ' +' + i.plus : ''}
        </b>
        <small>
          {grades[d.grade]} · {slotNames[d.slot]}
        </small>
      </div>
      <small>
        Lv. {d.level} · {d.jobs?.map((j) => jobs[j].name).join(' / ') ?? '공용'} · 내구 {i.durability}/100
      </small>
      <p>
        위력 {+stats.power.toFixed(2)} · 방어 {+stats.armor.toFixed(2)} · {optionText(d, i.option)}
      </p>
      {d.effect && <em>{d.effect}</em>}
      <small>제작 {i.maker}</small>
    </>
  )
}
function Confirm({ label, action }: { label: string; action: () => void }) {
  const [ask, set] = useState(false)
  if (!ask) return <button onClick={() => set(true)}>{label}</button>
  return (
    <div className="gearChoices">
      <button onClick={() => set(false)}>취소</button>
      <button
        className="gearCommit"
        onClick={() => {
          set(false)
          action()
        }}
      >
        {label} 확정
      </button>
    </div>
  )
}
export default function GuildVault({ view, send }: { view: View; send: (c: Cmd) => void }) {
  const fresh = useFresh(view)
  const { me, now } = view,
    guild = view.social.guild
  const { entries, mail, log } = view.vault ?? { entries: [], mail: [], log: [] }
  const [tab, set] = useState(guild ? 0 : 2)
  const member = (id: string) => guild?.members.find((m) => m.id === id)
  const canApprove = officer(member(me.id)?.role)
  const bag = me.gear
  const pieces = bag?.items.filter((i) => lendable(bag, i, now)) ?? []
  const act = (op: VaultCmd['op'], id: number, rev: number) => send({ type: 'vault', op, id, rev })
  return (
    <div className="gearDesk">
      <div className="gearTop">
        <span>
          맡긴 장비 {entries.length} / {vaultLimit}
        </span>
      </div>
      <nav>
        {['빌리기', '맡기기', mail.length ? '우편 ' + mail.length : '우편', '기록'].map((label, n) => {
          const Icon = icons[n]
          return (
            <button key={n} disabled={!guild && n !== 2} aria-pressed={tab === n} onClick={() => set(n)}>
              <Icon />
              {label}
            </button>
          )
        })}
      </nav>
      {me.zone !== 0 ? (
        <button className="gearCommit" onClick={() => send({ type: 'travel', zone: 0 })}>
          중앙홀에서 이용하기
        </button>
      ) : (
        <div key={tab} className="gearContent">
          {!guild && <small>길드에 가입하면 장비를 빌리거나 맡길 수 있습니다.</small>}
          {tab === 0 && guild && (
            <>
              <b>{guild.name} · 24시간 대여 · 1인 3점</b>
              <small>
                빌린 장비는 공방에서 착용하거나 수리하세요. 원소유자가 언제든 회수할 수 있습니다. 유산·복원
                장비는 서로 다른 계정의 길드장·부관 두 명이 승인해야 합니다.
              </small>
              <div className="gearOffers">
                {entries.map((row) => {
                  const { id, rev, piece: i, request: req, holder, lender } = row
                  const mine = lender === me.id
                  const use = canUse(catalogue[i.spec], me)
                  return (
                    <section className="gearCard" key={id + '-' + rev}>
                      <small>
                        #{id} · {member(lender)?.name} 소유 · 가방 #{row.inventory}
                      </small>
                      <Description piece={i} />
                      {holder && (
                        <>
                          <p>
                            {member(holder)?.name} 대여 중 · {stamp(row.expires!)}까지
                          </p>
                          {holder === me.id && <button onClick={() => act('return', id, rev)}>반납</button>}
                        </>
                      )}
                      {req && (
                        <>
                          <p>
                            {member(req.by)?.name} 신청 · {Math.max(0, Math.ceil((req.until - now) / 1000))}초
                            남음
                          </p>
                          <small>
                            {req.first
                              ? member(req.first)?.name + ' 1차 승인 · 다른 임원 대기'
                              : '첫 승인 대기'}
                          </small>
                          {canApprove && req.first !== me.id && (
                            <Confirm
                              label={req.first ? '최종 승인' : '1차 승인'}
                              action={() => act('approve', id, rev)}
                            />
                          )}
                          {(canApprove || mine || req.by === me.id) && (
                            <button onClick={() => act('deny', id, rev)}>신청 취소</button>
                          )}
                        </>
                      )}
                      {mine ? (
                        <Confirm label="내 우편함으로 회수" action={() => act('recall', id, rev)} />
                      ) : (
                        !holder &&
                        !req && (
                          <button
                            className="gearCommit"
                            disabled={!use || !i.durability}
                            onClick={() => act('borrow', id, rev)}
                          >
                            {!i.durability
                              ? '수리 필요'
                              : !use
                                ? '착용 조건 미달'
                                : catalogue[i.spec].grade >= 3
                                  ? '대여 승인 요청'
                                  : '빌리기'}
                          </button>
                        )
                      )}
                    </section>
                  )
                })}
                {!entries.length && <small>맡기기에서 첫 장비를 맡겨 보세요.</small>}
              </div>
            </>
          )}
          {tab === 1 && guild && (
            <>
              <b>빌려줄 장비 선택</b>
              <small>
                입고 즉시 다른 길드원이 빌릴 수 있습니다. 장비의 내구도는 사용하면 줄어듭니다. 소속이 바뀌면
                원소유자에게 반송됩니다.
              </small>
              <div className="gearOffers">
                {pieces.map((i) => (
                  <section key={i.id} className="gearCard">
                    <small>가방 #{i.id}</small>
                    <Description piece={i} />
                    {entries.length >= vaultLimit ? (
                      <small>창고가 가득 찼습니다.</small>
                    ) : (
                      <Confirm label="길드에 맡기기" action={() => act('deposit', i.id, bag!.rev)} />
                    )}
                  </section>
                ))}
                {!pieces.length && (
                  <small>
                    입고 가능한 장비가 없습니다. 정비 이상 장비의 착용, 잠금, 판매 등록을 해제하세요.
                  </small>
                )}
              </div>
            </>
          )}
          {tab === 2 && (
            <>
              <b>내 반송 우편함</b>
              <small>빈칸이 부족하면 가방을 정리한 뒤 다시 받으세요.</small>
              <div className="gearOffers">
                {mail.map((m) => (
                  <section className="gearCard" key={m.id}>
                    <small>
                      {stamp(m.at)} · {m.reason}
                    </small>
                    {m.piece ? (
                      <Description piece={m.piece} />
                    ) : (
                      <b>
                        {mats[m.mat!]} × {m.count}
                      </b>
                    )}
                    <button className="gearCommit" onClick={() => act('claim', m.id, 0)}>
                      가방으로 받기
                    </button>
                  </section>
                ))}
                {!mail.length && <small>받을 우편이 없습니다.</small>}
              </div>
            </>
          )}
          {tab === 3 && (
            <>
              <b>길드원 공개 기록 · 최근 50건</b>
              {log.map((l, i) => (
                <div key={i} className="gearCard">
                  <small>{stamp(l.at)} KST</small>
                  <p>{l.text}</p>
                </div>
              ))}
              {!log.length && <small>아직 기록이 없습니다.</small>}
            </>
          )}
        </div>
      )}
      <div className="gearToast" role="status">
        {fresh ?? '창고 시간은 한국 시간으로 표시됩니다.'}
      </div>
    </div>
  )
}
