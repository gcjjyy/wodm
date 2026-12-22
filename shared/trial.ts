export type TrialCmd = { type: 'trial'; rev: number } & (
  | { op: 'start' | 'retry' }
  | { op: 'step' | 'verdict'; choice: number }
  | { op: 'merge' | 'wire'; picks: [number, number] }
)
export type TrialRecord = { season: number; clears: number; bestMs: number; bestMisses: number }
export interface TrialState {
  rev: number
  stage: 'floor' | 'drawers' | 'wire' | 'verdict' | 'closed'
  seed: number
  startedAt: number
  misses: number
  wrong?: boolean
  until?: number
  title?: string
  firstClearAt?: number
  verdict?: number
  records: TrialRecord[]
}

export function validTrial(value: unknown): value is TrialCmd {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const c = value as Record<string, unknown>
  if (c.type !== 'trial' || typeof c.rev !== 'number' || !Number.isSafeInteger(c.rev) || c.rev < 0)
    return false
  const keys = Object.keys(c)
  if (!['type', 'op', 'rev'].every((k) => keys.includes(k))) return false
  if (c.op === 'start' || c.op === 'retry') return keys.length === 3
  if (keys.length !== 4) return false
  if (c.op === 'step' || c.op === 'verdict')
    return (
      keys.includes('choice') &&
      typeof c.choice === 'number' &&
      Number.isInteger(c.choice) &&
      c.choice >= 0 &&
      c.choice < (c.op === 'step' ? 4 : 2)
    )
  const a = c.picks
  return (
    (c.op === 'merge' || c.op === 'wire') &&
    keys.includes('picks') &&
    Array.isArray(a) &&
    a.length === 2 &&
    a[0] !== a[1] &&
    [a[0], a[1]].every((i) => Number.isInteger(i) && i >= 0 && i < 8)
  )
}

const day = 86400000
const opening = Date.parse('2026-12-21T00:00:00+09:00')
export const trialSeason = (now: number) => 1 + Math.max(0, Math.floor((now - opening) / (84 * day)))
export function displayDisk(s: TrialState, now: number) {
  return (
    s.firstClearAt !== undefined &&
    Math.floor((now - opening) / day) > Math.floor((s.firstClearAt - opening) / day)
  )
}
export const trialTitles = ['아홉 번째 증인', '빈 디스켓의 주인']
export const trialArt = ['그믐달', '모래시계', '등불', '깃펜', '종', '왕관', '돛단배']

// Both ends rebuild the evidence from one saved seed, including after reconnect.
export function trialBoard(seed: number) {
  function shuffle<T>(items: T[]) {
    for (let i = items.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const j = Math.floor((seed / 4294967296) * (i + 1))
      ;[items[i], items[j]] = [items[j], items[i]]
    }
    return items
  }
  const names = shuffle(['여울', '가람', '도하', '은재', '다온', '지호', '서린', '채운'])
  const glyphs = shuffle([...trialArt])
  const images = shuffle([...glyphs, glyphs[0]])
  const drawers = shuffle([...names]).map((name, i) => ({ art: images[i], name }))
  return { strikes: shuffle([0, 1, 2, 3]).slice(0, 3), drawers, names }
}
