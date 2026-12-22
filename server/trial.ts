import { countExhibits } from '../shared/expedition.js'
import {
  trialBoard,
  trialTitles,
  trialSeason,
  validTrial,
  type TrialCmd,
  type TrialState,
} from '../shared/trial.js'
import type { Player } from './simActors.js'
import { tell } from './simTrade.js'

function finish(p: Player, s: TrialState, choice: number, now: number) {
  const b = p.body
  const q = b.quests!
  const prior = q.decisions[8]
  if ((s.verdict !== undefined && s.verdict !== choice) || (prior && prior !== choice + 1)) return
  if (!prior && s.firstClearAt === undefined) {
    const decisions = q.decisions.slice()
    decisions[8] = choice + 1
    b.quests = { ...q, decisions, talked: q.talked | (1 << 8) }
    b.potions += 3
    tell(p, '한 칸의 자비 · 붉은 앰풀 +3')
  }
  const season = trialSeason(now)
  const last = s.records.find((r) => r.season === season)
  const elapsed = now - s.startedAt
  const better =
    !last || s.misses < last.bestMisses || (s.misses === last.bestMisses && elapsed < last.bestMs)
  const record = {
    season,
    clears: (last?.clears ?? 0) + 1,
    bestMs: better ? elapsed : last.bestMs,
    bestMisses: better ? s.misses : last.bestMisses,
  }
  const title = s.title ?? trialTitles[choice]
  b.trial = {
    ...s,
    stage: 'closed',
    verdict: choice,
    title,
    firstClearAt: s.firstClearAt ?? now,
    records: [record, ...s.records.filter((r) => r.season !== season)],
  }
  tell(
    p,
    s.firstClearAt === undefined
      ? '삭제국 재판 종결 · 칭호 「' + title + '」 획득'
      : '삭제국 재판 · 시즌 ' + season + ' 기록을 남겼습니다.',
  )
}

export function trialAct(p: Player, cmd: TrialCmd, now: number) {
  const b = p.body,
    s = b.trial
  if (
    !p.online ||
    b.hp <= 0 ||
    !validTrial(cmd) ||
    cmd.rev !== (s?.rev ?? 0) ||
    cmd.rev >= Number.MAX_SAFE_INTEGER
  )
    return
  if (b.zone !== 0 || countExhibits(b) !== 8)
    return tell(p, '전시품 여덟 점을 등록한 뒤 중앙홀에서 재판을 여세요.')
  const rev = cmd.rev + 1
  if (cmd.op === 'start' && (!s || s.stage === 'closed')) {
    b.trial = {
      ...s,
      rev,
      stage: 'floor',
      seed: Math.floor(Math.random() * 4294967296),
      startedAt: now,
      misses: 0,
      records: s?.records ?? [],
    }
    return
  }
  if (!s || s.stage === 'closed' || now < s.startedAt) return
  const next = { ...s, rev, wrong: false }
  const miss = { ...next, wrong: true, misses: s.misses + 1 }
  if (cmd.op === 'verdict' && s.stage === 'verdict') return finish(p, next, cmd.choice, now)
  const board = trialBoard(s.seed)
  if (cmd.op === 'step' && s.stage === 'floor') {
    b.trial = board.strikes.includes(cmd.choice) ? miss : { ...next, stage: 'drawers' }
  } else if (cmd.op === 'merge' && s.stage === 'drawers') {
    const [a, bIndex] = cmd.picks
    b.trial =
      board.drawers[a].art === board.drawers[bIndex].art
        ? { ...next, stage: 'wire', until: now + 15000 }
        : miss
  } else if (s.stage === 'wire' && s.until !== undefined) {
    if (now >= s.until) {
      if (cmd.op === 'retry') b.trial = { ...next, misses: s.misses + 1, until: now + 15000 }
      return
    }
    if (cmd.op !== 'wire') return
    const twins = board.drawers.filter((d, i) => board.drawers.some((r, j) => i !== j && d.art === r.art))
    b.trial = cmd.picks.every((pick, i) => board.names[pick] === twins[i].name)
      ? { ...next, stage: 'verdict', until: undefined }
      : miss
  }
}
