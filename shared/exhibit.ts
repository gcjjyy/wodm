export const routes = [
  { name: '점검로', place: '공명 회랑 · 불량 섹터', zones: [4, 6, 12, 14] },
  { name: '서고의 보조 승강기', place: '압축 서고', zones: [5, 13] },
  { name: '수도원의 샛문', place: '겹기억 수도원', zones: [7, 15] },
]
export const voteLimit = 3
export type ExhibitCmd = { type: 'vote'; index: number; rev: number }
export interface ExhibitView {
  active: number
  endsAt: number
  votes: number[]
  donations: number
  rev: number
  honors: Array<{ name: string; count: number }>
}
export function validVote(c: any): c is ExhibitCmd {
  return (
    c?.type === 'vote' &&
    Number.isInteger(c.index) &&
    c.index >= 0 &&
    c.index < routes.length &&
    Number.isSafeInteger(c.rev) &&
    c.rev >= 0
  )
}
