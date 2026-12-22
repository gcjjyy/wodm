import { randomUUID } from 'node:crypto'
import {
  closeSync,
  linkSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import type { Ops } from './desk.js'

const usage = [
  'npm run ops -- status',
  'npm run ops -- notice <분> <경험치 추가율 0~1000> <공지 문구>',
  'npm run ops -- mute <캐릭터명> <분>  (0분은 해제)',
  'npm run ops -- reports',
  'npm run ops -- backup',
  'npm run ops -- clear  (공지와 모든 채팅 제한 해제)',
].join('\n')

class OpsError extends Error {}
const invalid = '운영 설정을 읽을 수 없습니다. ops.json을 점검하세요.'
const control = /[\p{C}\u2028\u2029]/gu
const heroName = /^[가-힣a-zA-Z0-9]{2,12}$/
const kst = (time: number) => new Date(time + 9 * 3600000).toISOString().slice(0, 19).replace('T', ' ')
const secret = /(?:[a-f0-9]{6}[-\s]?){7}[a-f0-9]{6,}|(?:wodm|token|password|쿠키|복구코드)\s*[=:]\s*\S+/gi
const printable = (s: string) => s.replace(control, '').replace(secret, '[비공개]')
const messageOk = (s: unknown): s is string =>
  typeof s === 'string' && s.length <= 120 && s.trim() === s && printable(s) === s
const uint = (n: unknown, max = Number.MAX_SAFE_INTEGER): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= max
const initial = (): Ops => ({ news: '', until: 0, boost: 0, muted: Object.create(null) })
const conf = (dir: string) => join(dir, 'ops.json')

function load(dir: string, now: number): Ops {
  const out = initial()
  const file = conf(dir)
  const stat = lstatSync(file, { throwIfNoEntry: false })
  if (!stat) return out
  if (!stat.isFile()) throw new OpsError(invalid)
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    if (
      !messageOk(parsed.news) ||
      !uint(parsed.boost, 1000) ||
      !uint(parsed.until, 8.64e15 - 86400000) ||
      !parsed.muted ||
      typeof parsed.muted !== 'object' ||
      Array.isArray(parsed.muted)
    )
      throw new OpsError(invalid)
    if (parsed.until > now) {
      out.news = parsed.news
      out.boost = parsed.boost
      out.until = parsed.until
    }
    for (const [name, end] of Object.entries(parsed.muted)) {
      if (!heroName.test(name) || !uint(end, 8.64e15 - 86400000)) throw new OpsError(invalid)
      if (end > now) out.muted[name] = end
    }
  } catch {
    throw new OpsError(invalid)
  }
  return out
}

// A missing or invalid control file must never interrupt a live simulation tick.
export function readOps(path: string, now = Date.now()): Ops {
  try {
    return load(path, now)
  } catch {
    return initial()
  }
}
function update(dir: string, state: Ops) {
  const file = join(dir, '.ops-' + randomUUID())
  try {
    writeFileSync(file, JSON.stringify(state) + '\n', { flag: 'wx', mode: 0o600, flush: true })
    renameSync(file, conf(dir))
  } finally {
    rmSync(file, { force: true })
  }
}

function describe(state: Ops) {
  const lines = [
    state.news
      ? '공지 · ' + state.news + ' · 경험치 +' + state.boost + '% · ' + kst(state.until) + ' KST 종료'
      : '진행 중인 공지 없음',
  ]
  for (const [name, until] of Object.entries(state.muted))
    lines.push('채팅 제한 · ' + name + ' · ' + kst(until) + ' KST 해제')
  if (lines.length === 1) lines.push('채팅 제한 없음')
  return lines.join('\n')
}
function database(dir: string) {
  const file = join(dir, 'world.db')
  if (!lstatSync(file, { throwIfNoEntry: false })?.isFile())
    throw new OpsError('WODM_DATA 경로에 world.db가 없습니다.')
  return new DatabaseSync(file, { readOnly: true })
}
function character(dir: string, name: string) {
  const db = database(dir)
  try {
    const row = db.prepare('SELECT name FROM heroes WHERE name=? COLLATE NOCASE').get(name)
    if (!row) throw new OpsError('캐릭터를 찾지 못했습니다.')
    return String(row.name)
  } finally {
    db.close()
  }
}
type Event = { number: number; at: number; by: string; to?: string; message: string }
type Ticket = { id: number; at: number; by: string; target: string; reason: string; evidence: Event[] }
function reports(dir: string) {
  const db = database(dir)
  try {
    // Read only the saved tickets. Session records, ownership and recovery data stay out of the output.
    const row = db
      .prepare("SELECT json_extract(data,'$.desk.reports') AS records FROM saves WHERE id=1")
      .get()
    const tickets: Ticket[] = JSON.parse(String(row?.records ?? '[]'))
    const lookup = db.prepare('SELECT name FROM heroes WHERE id=?')
    const names = new Map<string, string>()
    const who = (id: string) => {
      if (!names.has(id)) names.set(id, printable(String(lookup.get(id)?.name ?? '알 수 없는 캐릭터')))
      return names.get(id)!
    }
    const lines: string[] = []
    for (const t of tickets.slice(-20).reverse()) {
      if (!uint(t.at) || !uint(t.id)) continue
      lines.push(
        '#' +
          t.id +
          ' · ' +
          kst(t.at) +
          ' KST · ' +
          who(t.by) +
          ' → ' +
          who(t.target) +
          ' · ' +
          printable(t.reason),
      )
      const participant = (id: string) => id === t.by || id === t.target
      for (const e of t.evidence.slice(-20)) {
        if (
          !uint(e.at) ||
          !uint(e.number) ||
          e.at < t.at - 60000 ||
          e.at > t.at ||
          !participant(e.by) ||
          (e.to && !participant(e.to))
        )
          continue
        const parties = who(e.by) + (e.to ? ' → ' + who(e.to) : '')
        lines.push(
          '  #' +
            e.number +
            ' · ' +
            kst(e.at).slice(11) +
            ' · ' +
            parties +
            ' · ' +
            printable(e.message).slice(0, 240),
        )
      }
    }
    return lines.join('\n') || '저장된 신고가 없습니다.'
  } finally {
    db.close()
  }
}

// SQLite online backup includes committed WAL pages. Publish a complete standalone file
// without overwriting a concurrent backup or rotating manual operator snapshots.
async function snapshot(dir: string, now: number, daily: boolean) {
  const folder = join(dir, 'backups')
  const tag = kst(now)
  const name = daily
    ? 'daily-' + tag.slice(0, 10)
    : 'manual-' + tag.replace(/[ :]/g, '-') + '-' + randomUUID().slice(0, 8)
  const target = join(folder, name + '.db')
  if (daily && lstatSync(target, { throwIfNoEntry: false })?.isFile()) return
  const db = database(dir)
  const temp = join(folder, '.copy-' + randomUUID())
  try {
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    if (!lstatSync(folder).isDirectory()) throw new OpsError('백업 폴더를 확인하세요.')
    closeSync(openSync(temp, 'wx', 0o600))
    await backup(db, temp)
    const copy = new DatabaseSync(temp)
    try {
      // A backup must open on read-only media without WAL or shared-memory side files.
      copy.exec('PRAGMA journal_mode=DELETE')
      if (copy.prepare('PRAGMA quick_check').get()?.quick_check !== 'ok')
        throw new OpsError('백업 무결성 검사에 실패했습니다.')
    } finally {
      copy.close()
    }
    try {
      linkSync(temp, target)
    } catch (error) {
      if (daily && (error as NodeJS.ErrnoException).code === 'EEXIST') return
      throw error
    }
    if (daily) {
      const days = readdirSync(folder, { withFileTypes: true })
        .filter((f) => f.isFile() && /^daily-\d{4}-\d\d-\d\d\.db$/.test(f.name))
        .map((f) => f.name)
        .sort()
      for (const old of days.slice(0, -7)) rmSync(join(folder, old), { force: true })
    }
    return target
  } finally {
    db.close()
    for (const suffix of ['', '-shm', '-wal', '-journal']) rmSync(temp + suffix, { force: true })
  }
}

/** Opt in by calling at startup and periodically, e.g. every hour. Uses the KST calendar date. */
export function backupDaily(dir: string, now = Date.now()): Promise<string | undefined> {
  return snapshot(dir, now, true)
}

function numberArg(raw: string, min: number, max: number) {
  if (!/^\d+$/.test(raw) || !uint(Number(raw), max) || Number(raw) < min)
    throw new OpsError('숫자 범위를 확인하세요.\n' + usage)
  return Number(raw)
}
export async function runOps(dir: string, argv: string[], now = Date.now()): Promise<string> {
  const [cmd, ...args] = argv
  if ((cmd === 'help' || cmd === '--help') && !args.length) return usage
  if (cmd === 'reports' && !args.length) return reports(dir)
  if (cmd === 'backup' && !args.length) {
    const file = await snapshot(dir, now, false)
    if (!file) throw new OpsError('백업을 완료하지 못했습니다.')
    return '백업 완료 · backups/' + basename(file)
  }
  if (cmd === 'status' && !args.length) return describe(load(dir, now))
  if (cmd === 'clear' && !args.length) {
    update(dir, initial())
    return '공지와 채팅 제한을 해제했습니다.'
  }
  if (cmd === 'notice' && args.length >= 3) {
    const duration = numberArg(args[0], 1, 525600)
    const boost = numberArg(args[1], 0, 1000)
    const news = args.slice(2).join(' ').trim()
    if (!news || !messageOk(news))
      throw new OpsError('비공개 정보와 제어 문자를 제외한 1~120자 공지 문구를 입력하세요.')
    const state = load(dir, now)
    Object.assign(state, { news, boost, until: now + duration * 60000 })
    update(dir, state)
    return describe(state)
  }
  if (cmd === 'mute' && args.length === 2) {
    const minutes = numberArg(args[1], 0, 525600)
    const name = args[0].trim().normalize('NFC')
    if (!heroName.test(name)) throw new OpsError('캐릭터 이름을 확인하세요.')
    const canonical = character(dir, name)
    const state = load(dir, now)
    if (minutes) state.muted[canonical] = now + minutes * 60000
    else delete state.muted[canonical]
    update(dir, state)
    return describe(state)
  }
  throw new OpsError(usage)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    console.log(await runOps(resolve(process.env.WODM_DATA || './data'), process.argv.slice(2)))
  } catch (error) {
    console.error(
      error instanceof OpsError
        ? error.message
        : '작업을 완료하지 못했습니다. 데이터 폴더와 파일 권한을 확인하세요.',
    )
    process.exitCode = 1
  }
}
