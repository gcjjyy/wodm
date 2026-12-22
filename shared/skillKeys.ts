// Positions 0–5 identify class skills, position 6 the racial ability. Only the
// binding changes: cooldowns, unlocks and targeting always use the skill index.
export const defaultKeys = '123456F'
export const availableKeys = '1234567890F'
export function validKeys(keys: unknown): keys is string {
  return typeof keys === 'string' && keys.length === 7 && /^[0-9F]+$/.test(keys) && new Set(keys).size === 7
}
export function rebind(keys: string, index: number, key: string) {
  const other = keys.indexOf(key)
  const result = [...keys]
  if (other >= 0) result[other] = keys[index]
  result[index] = key
  return result.join('')
}
export function skillKey(code: string) {
  if (code === 'KeyF') return 'F'
  if (/^(Digit|Numpad)[0-9]$/.test(code)) return code.slice(-1)
}
