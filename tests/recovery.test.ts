import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { WebSocket } from 'ws'
import { run } from '../server/index.js'

const cookieOf = (r: Response) => {
  const header = r.headers.get('set-cookie')
  assert(header?.includes('HttpOnly') && header.includes('SameSite=Strict'))
  return header!.split(';')[0]
}

async function fixture(t: TestContext, persistent = false) {
  const dir = persistent ? mkdtempSync('.test-recovery-') : ''
  const path = dir ? dir + '/world.db' : ':memory:'
  let server = await run(0, path)
  t.after(async () => {
    await server.close()
    if (dir) rmSync(dir, { recursive: true, force: true })
  })
  const restart = async () => {
    await server.close()
    server = await run(0, path)
  }
  const post = (
    cookie: string,
    body: unknown,
    headers: Record<string, string> = {},
    endpoint = '/api/recovery',
  ) =>
    fetch(server.url + endpoint, {
      method: 'POST',
      headers: { cookie, origin: server.url, 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    })
  const roster = (cookie = '') => fetch(server.url + '/api/roster', { headers: { cookie } })
  let serial = 0
  const account = async (...names: string[]) => {
    const cookie = cookieOf(
      await post('', { username: 'member' + ++serial, password: 'testpass1234' }, {}, '/api/register'),
    )
    for (const name of names) {
      const r = await post(cookie, { name, race: 0, job: 0 }, {}, '/api/roster')
      assert.equal(r.status, 201)
    }
    return cookie
  }
  const issue = async (cookie: string) => {
    const r = await post(cookie, { op: 'issue' })
    assert.equal(r.status, 200)
    assert.equal(r.headers.get('cache-control'), 'no-store')
    const { code } = await r.json()
    assert(typeof code === 'string' && /^(?:[A-F0-9]{6}-){7}[A-F0-9]{6}$/.test(code))
    return code
  }
  const restore = (cookie: string, code: string) => post(cookie, { op: 'restore', code })
  const socket = (cookie: string, id: string) =>
    new WebSocket(server.url.replace('http', 'ws') + '/ws?id=' + id, {
      origin: server.url,
      headers: { cookie },
    })
  return { account, issue, restore, post, roster, socket, restart, path, dir, url: server.url }
}

test('one-use recovery survives restart, keeps hero IDs and voting order, and invalidates both prior sessions', async (t) => {
  const f = await fixture(t, true)
  const owner = await f.account('차폐기사장', '봉인해제', '나무그늘')
  const target = await f.account()
  const before = (await (await f.roster(owner)).json()).heroes
  const code = await f.issue(owner)
  for (const file of readdirSync(f.dir, { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue
    const bytes = readFileSync(file.parentPath + '/' + file.name)
    assert(!bytes.includes(code) && !bytes.includes(code.replaceAll('-', '').toLowerCase()))
  }
  await f.restart()
  const result = await f.restore(target, code.toLowerCase())
  assert.equal(result.status, 200)
  const fresh = cookieOf(result)
  assert(fresh !== owner && fresh !== target)
  const after = await (await f.roster(fresh)).json()
  assert.deepEqual(after.heroes, before)
  assert(!JSON.stringify(after).includes(code))
  assert.equal((await f.restore(await f.account(), code)).status, 400)
  for (const old of [owner, target]) {
    assert.equal((await f.post(old, { op: 'issue' })).status, 403)
    const rejected = f.socket(old, before[0].id)
    const [, res] = await once(rejected, 'unexpected-response')
    assert.equal(res.statusCode, 403)
    res.resume()
  }
  const ws = f.socket(fresh, before[2].id)
  const [message] = await once(ws, 'message')
  assert.equal(JSON.parse(message.toString()).me.id, before[2].id)
  ws.close()
  await once(ws, 'close')
})

test('occupied recipients and connected source characters block recovery without consuming the code', async (t) => {
  const f = await fixture(t)
  const source = await f.account('봉황', '안개')
  const occupied = await f.account('대장간')
  const target = await f.account()
  const code = await f.issue(source)
  assert.equal((await f.restore(occupied, code)).status, 409)
  assert.equal((await (await f.roster(occupied)).json()).heroes[0].name, '대장간')
  const id = (await (await f.roster(source)).json()).heroes[1].id
  const ws = f.socket(source, id)
  await once(ws, 'open')
  assert.equal((await f.restore(target, code)).status, 409)
  assert.equal((await f.post(source, { op: 'issue' })).status, 409)
  ws.close()
  await once(ws, 'close')
  assert.equal((await f.restore(target, code)).status, 200)
})

test('issuing a replacement revokes the old code and concurrent redemption succeeds only once', async (t) => {
  const f = await fixture(t)
  const source = await f.account('별자리')
  const first = await f.issue(source)
  const second = await f.issue(source)
  assert(first !== second)
  const a = await f.account(),
    b = await f.account()
  assert.equal((await f.restore(a, first)).status, 400)
  const responses = await Promise.all([f.restore(a, second), f.restore(b, second)])
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 400])
  const denied = responses.find((r) => !r.ok)!
  assert.equal(denied.headers.get('set-cookie'), null)
  assert(!(await denied.text()).includes(second))
})

test('a database write failure rolls back both ownership and code consumption', async (t) => {
  const f = await fixture(t, true)
  const owner = await f.account('서쪽숲')
  const target = await f.account()
  const code = await f.issue(owner)
  const db = new DatabaseSync(f.path)
  try {
    db.exec(
      "CREATE TRIGGER fail_recovery BEFORE DELETE ON accounts BEGIN SELECT RAISE(ABORT,'test failure'); END;",
    )
    const failed = await f.restore(target, code)
    assert(!failed.ok)
    assert(!(await failed.text()).includes('test failure'))
    assert.equal((await (await f.roster(owner)).json()).heroes[0].name, '서쪽숲')
    assert.equal((await (await f.roster(target)).json()).heroes.length, 0)
    db.exec('DROP TRIGGER fail_recovery')
    assert.equal((await f.restore(target, code)).status, 200)
  } finally {
    db.close()
  }
})

test('recovery accepts only same-origin JSON POSTs from valid browsers, with strict bodies and throttling', async (t) => {
  const f = await fixture(t)
  const empty = await f.account()
  const issue = { op: 'issue' }
  assert.equal((await fetch(f.url + '/api/recovery', { headers: { cookie: empty } })).status, 403)
  assert.equal((await f.post('', issue)).status, 403)
  assert.equal((await f.post(empty, issue, { origin: 'https://elsewhere.invalid' })).status, 403)
  assert.equal((await f.post(empty, issue, { 'content-type': 'application/jsonp' })).status, 403)
  assert.equal((await f.post(empty, issue)).status, 409)
  assert.equal((await f.post(empty, { op: 'not-an-operation' })).status, 400)
  assert.equal((await f.post(empty, { op: 'issue', code: 'x' })).status, 400)
  assert.equal((await f.post(empty, { op: 'restore', code: [] })).status, 400)
  assert.equal((await f.restore(empty, 'x'.repeat(4096))).status, 413)
  assert.equal((await f.restore(empty, 'bad input')).status, 400)
  assert.equal((await f.restore(empty, 'A'.repeat(48))).status, 429)
  assert.equal((await f.roster(empty)).status, 200)
})

test('switching browsers on one IP cannot bypass the recovery rate limit', async (t) => {
  const f = await fixture(t)
  for (let i = 0; i < 24; i++) {
    assert.equal((await f.restore(await f.account(), 'A'.repeat(48))).status, 400)
  }
  assert.equal((await f.restore(await f.account(), 'A'.repeat(48))).status, 429)
})

test('legacy roster binds once, authentication rotates sessions and only an offline owner can delete', async (t) => {
  const f = await fixture(t, true)
  const { Accounts } = await import('../server/accounts.js')
  const db = new Accounts(f.path)
  t.after(() => db.close())
  const owner = db.createToken(),
    guest = 'wodm=' + owner
  const hero = db.create(owner, { name: '첫기록', race: 0, job: 0 })
  const second = db.create(owner, { name: '다음기록', race: 0, job: 0 })
  const credentials = { username: 'old_player', password: 'a-long-test-pass' }
  const remove = (cookie: string, name = hero.name) =>
    f.post(cookie, { id: hero.id, name }, {}, '/api/delete')
  assert.equal((await (await f.roster(guest)).json()).legacyCount, 2)
  assert.equal((await remove(guest)).status, 403)
  const first = cookieOf(await f.post(guest, credentials, {}, '/api/register'))
  assert.equal((await (await f.roster(first)).json()).heroes.length, 2)
  assert.equal((await (await f.roster(guest)).json()).legacyCount, 0)
  assert.equal((await f.post('', credentials, {}, '/api/register')).status, 400)
  const other = cookieOf(
    await f.post(guest, { ...credentials, username: 'second_player' }, {}, '/api/register'),
  )
  assert.equal((await remove(other)).status, 400)
  assert.equal(
    (await f.post('', { ...credentials, password: 'invalid-password' }, {}, '/api/login')).status,
    401,
  )
  const ws = f.socket(first, hero.id)
  await once(ws, 'message')
  assert.equal((await remove(first)).status, 409)
  const closed = once(ws, 'close')
  await f.post(first, {}, {}, '/api/logout')
  await closed
  assert.equal((await remove(first)).status, 403)
  const next = cookieOf(await f.post('', credentials, {}, '/api/login'))
  assert.notEqual(first, next)
  assert.equal((await remove(next, '오타')).status, 400)
  assert.equal((await remove(next)).status, 200)
  assert.equal(db.anchor(owner), hero.id)
  assert.equal(db.list(owner)[0].id, second.id)
  await f.restart()
  const list = (await (await f.roster(next)).json()).heroes
  assert.deepEqual(
    list.map((h: { id: string }) => h.id),
    [second.id],
  )
  assert.ok(!db.load().players.some((p: any) => p.body.id === hero.id))
})
