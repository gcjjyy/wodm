import test from 'node:test'
import assert from 'node:assert/strict'
import { WebSocket } from 'ws'
import { run } from '../server/index.js'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import type { View } from '../shared/protocol.js'
test(
  'two sessions, authenticated WS ownership, character and upgrade persist across restart',
  { timeout: 15000 },
  async () => {
    const path = mkdtempSync(tmpdir() + '/wodm-test-')
    let server = await run(0, path + '/main.db')
    async function create(name: string) {
      const res = await fetch(server.url + '/api/register', {
        method: 'POST',
        headers: { origin: server.url, 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'id' + name, password: 'testpass1234' }),
      })
      const cookie = res.headers.get('set-cookie')!.split(';')[0]
      const response = await fetch(server.url + '/api/roster', {
        method: 'POST',
        headers: { cookie, origin: server.url, 'content-type': 'application/json' },
        body: JSON.stringify({ name, race: 0, job: 0 }),
      })
      const { id } = await response.json()
      return { cookie, id }
    }
    function socket(c: { cookie: string; id: string }) {
      return new WebSocket(server.url.replace('http', 'ws') + '/ws?id=' + c.id, {
        origin: server.url,
        headers: { cookie: c.cookie },
      })
    }
    async function waitFor(ws: WebSocket, fn: (v: View) => boolean) {
      for (;;) {
        const [buf] = await once(ws, 'message')
        const data: View = JSON.parse(buf.toString())
        if (fn(data)) return data
      }
    }
    try {
      const a = await create('소나무'),
        b = await create('파랑새')
      const refused = socket({ ...a, id: b.id })
      const [, res] = await once(refused, 'unexpected-response')
      assert.equal(res.statusCode, 403)
      res.resume()
      const s = socket(a),
        t = socket(b)
      const v = await waitFor(s, (q) => q.players.length === 2)
      assert.equal(v.me.name, '소나무')
      s.send(JSON.stringify({ type: 'enhance' }))
      s.send(JSON.stringify({ type: 'move', x: 3, z: 4 }))
      await waitFor(t, (q) => q.players.some((p) => p.id === a.id && p.x > 0))
      await waitFor(s, (q) => q.me.plus === 1)
      await server.close()
      server = await run(0, path + '/main.db')
      const again = await waitFor(socket(a), () => true)
      assert.equal(again.me.plus, 1)
      assert.equal(again.me.credits, 120)
      const roster = await fetch(server.url + '/api/roster', { headers: { cookie: a.cookie } }).then((r) =>
        r.json(),
      )
      assert.equal(roster.heroes[0].plus, 1)
      assert.equal(roster.heroes[0].level, 1)
      assert.equal(roster.heroes.length, 1)
    } finally {
      await server.close()
      rmSync(path, { recursive: true, force: true })
    }
  },
)
