export const driveZone = 18
export const driveLevel = 30
export const driveTitle = '영번 복구자'
export const driveGoal = 250
export const driveDay = (now: number) => Math.floor((now + 4 * 3600000) / 86400000)
export type DriveStep = 'ready' | 'guards' | 'core' | 'shield' | 'overclock' | 'won' | 'lost'
export type DriveRecord = { clears: number; best: number; day: number; next: number }
export type DriveView = { step: DriveStep; until: number; points: number; members: number }
export const driveNames: Record<DriveStep, string> = {
  ready: '경비기 공격으로 시작',
  guards: '경비기 두 기 격파',
  core: '영번 감시자 공격',
  shield: '좌우 동력 장치 파괴',
  overclock: '과열된 감시자 격파',
  won: '복구 성공',
  lost: '시간 초과',
}
export const driveClock = (ms: number) => {
  const n = Math.max(0, Math.ceil(ms / 1000))
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
}
