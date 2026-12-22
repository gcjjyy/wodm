import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { Accounts } from '../server/accounts.js'
import { backupDaily, readOps, runOps } from '../server/ops.js'

const at = Date.parse('2026-12-21T23:59:30+09:00')
function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'wodm-ops-test-'))
  const db = new Accounts(join(dir, 'world.db'))
  const token = db.createToken()
  const a = db.create(token, { name: '낮근무', race: 0, job: 0 })
  const b = db.create(token, { name: 'Night7', race: 0, job: 0 })
  t.after(() => {
    db.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const exec = (...args: string[]) => runOps(dir, args, at)
  return { dir, db, token, a, b, exec, file: join(dir, 'ops.json') }
}
test('operation edits preserve independent deadlines, canonicalize names and only persist public instructions', async (t) => {
  const { dir, file, exec, token } = setup(t)
  assert.equal(readOps(dir, at).news, '')
  assert.ok(!readdirSync(dir).includes('ops.json'))
  await exec('notice', '5', '25', '경험치', '축제')
  const old = statSync(file)
  await exec('mute', 'nIGHT7', '3')
  const ops = readOps(dir, at)
  assert.equal(ops.news, '경험치 축제')
  assert.equal(ops.boost, 25)
  assert.equal(ops.until, at + 300000)
  assert.equal(ops.muted.Night7, at + 180000)
  assert.notEqual(statSync(file).ino, old.ino)
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.ok(!readFileSync(file, 'utf8').includes(token))
  assert.ok(!JSON.stringify(readOps(dir, at + 180000)).includes('Night7'))
  assert.equal(readOps(dir, at + 300000).boost, 0)
  const status = await exec('status')
  assert.match(status, /경험치 축제/)
  assert.match(status, /Night7/)
  await exec('mute', 'Night7', '0')
  assert.equal(Object.keys(readOps(dir, at).muted).length, 0)
  await exec('mute', '낮근무', '9')
  await exec('clear')
  assert.equal(readOps(dir, at).news, '')
  assert.equal(Object.keys(readOps(dir, at).muted).length, 0)
  assert.ok(!readdirSync(dir).some((n) => n.startsWith('.ops')))
})
test('malformed and credential-like input never replaces earlier valid operations', async (t) => {
  const { file, exec, dir, token } = setup(t)
  await exec('notice', '3', '0', '임시 점검')
  const old = readFileSync(file, 'utf8')
  for (const bad of [
    ['notice', '0', '10', '점검'],
    ['notice', '1', '-1', '점검'],
    ['notice', '1', '200000', '점검'],
    ['notice', '5', '1.2', 'text'],
    ['notice', '1', '10'],
    ['notice', '1', '2', '\x1b[0m'],
    ['notice', '1', '5', token],
    ['notice', '1', '0', 'A'.repeat(200)],
    ['mute', '모름', '5'],
    ['mute', '낮근무', '-1'],
    ['mute', '낮근무', '4', 'abc'],
    ['clear', 'extra'],
    ['bogus'],
  ])
    await assert.rejects(exec(...bad))
  assert.equal(readFileSync(file, 'utf8'), old)
  writeFileSync(file, '{')
  assert.doesNotThrow(() => readOps(dir))
  await assert.rejects(exec('status'))
  await exec('clear')
  assert.equal(readOps(dir, at).boost, 0)
})
test('reports resolve names, exclude unrelated whispers and expired evidence, redact credentials and controls', async (t) => {
  const { db, a, b, token, exec } = setup(t)
  const code = Array(8).fill('AABBCC').join('-')
  const event = { number: 21, at: at - 30000, by: b.id, to: a.id, message: '공격 72' }
  db.save({
    owners: [token],
    desk: {
      serial: 32,
      reports: [
        {
          id: 32,
          by: a.id,
          target: b.id,
          reason: '거래 사기',
          at,
          evidence: [
            event,
            { ...event, number: 22, message: '비밀 ' + token + ' ' + code + '\x1b[0m' },
            { ...event, to: 'other', message: '불필요한 귓속말' },
            { ...event, at: at - 60100, message: '오래된 공격' },
          ],
        },
      ],
    },
  })
  const out = await exec('reports')
  for (const visible of ['낮근무', 'Night7', '거래 사기', '#32', '공격 72', '비밀'])
    assert.ok(out.includes(visible), out)
  for (const hidden of [token, code, a.id, b.id, '\x1b', '오래된 공격', '불필요한 귓속말'])
    assert.ok(!out.includes(hidden), hidden)
  await exec('clear')
  assert.equal(await exec('reports'), out)
})
test('online backup includes committed WAL state, rotates only seven KST daily files and keeps manual copies', async (t) => {
  const { dir, db, exec } = setup(t)
  db.save({ at })
  const folder = join(dir, 'backups')
  await exec('backup')
  const manual = readdirSync(folder).find((n) => n.startsWith('manual-'))!
  assert.ok(manual)
  const name = await backupDaily(dir, at)
  assert.ok(name?.endsWith('daily-2026-12-21.db'))
  assert.equal(await backupDaily(dir, at + 1000), undefined)
  assert.equal(statSync(name!).mode & 0o777, 0o600)
  const check = new DatabaseSync(name!, { readOnly: true })
  try {
    assert.equal(check.prepare('SELECT data FROM saves WHERE id=1').get()!.data, JSON.stringify({ at }))
    assert.equal(check.prepare('PRAGMA journal_mode').get()?.journal_mode, 'delete')
  } finally {
    check.close()
  }
  for (let i = 0; i < 8; i++) await backupDaily(dir, at + 30000 + i * 86400000)
  const files = readdirSync(folder)
    .filter((n) => n.endsWith('.db'))
    .sort()
  assert.equal(files.length, 8)
  assert.equal(readdirSync(folder).length, 8)
  assert.equal(files[0], 'daily-2026-12-23.db')
  assert.equal(files[6], 'daily-2026-12-29.db')
  assert.ok(files.includes(manual))
})
test('CLI runs under node --import tsx with isolated WODM_DATA, fails closed on missing DB and never prints secrets', (t) => {
  const { dir, token } = setup(t)
  const call = (target: string, ...args: string[]) =>
    spawnSync(process.execPath, ['--import', 'tsx', 'server/ops.ts', ...args], {
      encoding: 'utf8',
      env: { ...process.env, WODM_DATA: target },
    })
  const ok = call(dir, 'notice', '10', '10', '첫 전시')
  assert.equal(ok.status, 0, ok.stderr)
  assert.equal(readOps(dir).news, '첫 전시')
  const fail = call(dir, 'mute', token, '3')
  assert.notEqual(fail.status, 0)
  assert.ok(!(fail.stderr + fail.stdout).includes(token))
  const empty = mkdtempSync(join(dir, 'empty-'))
  assert.notEqual(call(empty, 'backup').status, 0)
  assert.equal(readdirSync(empty).length, 0)
})
test('competing daily jobs publish one complete file and leave no temporary copy', async (t) => {
  const { dir, db } = setup(t)
  db.save({ serial: 3 })
  const names = await Promise.all([backupDaily(dir, at), backupDaily(dir, at)])
  assert.equal(names.filter(Boolean).length, 1)
  assert.deepEqual(readdirSync(join(dir, 'backups')), ['daily-2026-12-21.db'])
})
