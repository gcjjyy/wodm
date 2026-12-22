import { npcs } from '../shared/catalog.js'
import { areas } from '../shared/expedition.js'
import { blankGear } from '../shared/gear.js'
import { dispatches, blankMail, mailOpen, mailReward, validMail, type MailCmd } from '../shared/outbox.js'
import type { Player } from './simActors.js'
import { tell } from './simTrade.js'

const answers = [1, 2, 0, 1, 2, 0, 1, 2]
export function mailKill(p: Player, zone: number) {
  const b = p.body,
    s = b.mail
  if (!s?.active || b.zone !== zone || !b.hp) return
  const d = dispatches[s.step]
  if (!d || d.zone !== zone || s.hits >= d.goal) return
  b.mail = { ...s, hits: s.hits + 1 }
  if (b.mail.hits === d.goal) tell(p, '송신 기록 수집 완료 · 목표 창에서 기록을 판독하세요.')
}
export function mailAct(p: Player, c: MailCmd) {
  const b = p.body,
    s = b.mail ?? blankMail()
  if (!validMail(c) || !p.online || b.hp <= 0 || s.step !== c.step || !mailOpen(b, c.step)) return
  const i = c.step,
    d = dispatches[i],
    npc = npcs[d.npc]
  if (c.op === 'decode') {
    if (i === 8 || !s.active || s.decoded || s.hits < d.goal || b.zone !== d.zone) return
    const decoded = answers[i] === c.choice
    b.mail = { ...s, decoded, miss: !decoded }
    return tell(
      p,
      decoded ? '판독 완료 · ' + npc.name + '에게 보고하세요.' : '기록이 맞지 않습니다. 다시 선택하세요.',
    )
  }
  if (b.zone !== npc.zone) return
  if (c.op === 'accept') {
    if (s.active || i === 8) return
    b.mail = { ...s, active: true }
    return tell(p, d.title + ' · 의뢰 수락')
  }
  if (i === 8 ? c.op !== 'send' : c.op !== 'report' || !s.active || !s.decoded) return
  const g = b.gear ?? blankGear(),
    key = i === 8 ? 'originals' : 'fragments'
  const counts = g[key]?.slice() ?? areas.map(() => 0)
  counts[Math.min(7, i)] += i === 8 ? 1 : 2
  b.gear = { ...g, [key]: counts }
  b.credits += mailReward(i)
  b.mail = { ...blankMail(), step: i + 1, ending: c.op === 'send' ? c.choice : undefined }
  tell(
    p,
    d.title + ' 완료 · +' + mailReward(i) + ' Cr · ' + (i === 8 ? '최종 보존고 원본 1개' : '복원 조각 2개'),
  )
}
