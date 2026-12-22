/** xvfb-run -a node --import tsx tests/speech-browser.ts */
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { WebSocket } from 'ws'
import { run } from '../server/index.js'

const game = await run(0, ':memory:')
const ui = await createServer({
  configFile: false,
  server: {
    host: '127.0.0.1',
    port: 8837,
    strictPort: true,
    hmr: false,
    proxy: {
      '/api': { target: game.url, changeOrigin: false },
      '/ws': { target: game.url.replace('http', 'ws'), ws: true },
    },
  },
})
const browser = await chromium.launch({
  headless: false,
  executablePath: process.env.CHROME_BIN,
  args: [
    '--no-sandbox',
    '--enable-webgl',
    '--use-gl=angle',
    '--use-angle=gl',
    '--ignore-gpu-blocklist',
    '--disable-vulkan',
    '--disable-dev-shm-usage',
  ],
})
try {
  await ui.listen()
  const p = await browser.newPage({ viewport: { width: 1160, height: 750 } })
  p.setDefaultTimeout(15000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  let moves = 0
  p.on('websocket', (s) =>
    s.on('framesent', (f) => {
      if (JSON.parse(f.payload.toString()).type === 'move') moves++
    }),
  )
  await p.goto(ui.resolvedUrls!.local[0])
  await p.getByRole('button', { name: '회원가입' }).click()
  await p.locator('[name=username]').fill('talker')
  await p.locator('[name=password]').fill('testpass1234')
  await p.locator('[name=repeat]').fill('testpass1234')
  await p.locator('.accessGo').click()
  await p.locator('input[name=name]').fill('기록자')
  await p.getByRole('button', { name: '박물관 입장' }).click()
  const label = p.locator('.tag.self')
  await label.waitFor()
  assert(
    await label.evaluate((e) => e.tagName !== 'BUTTON' && getComputedStyle(e).pointerEvents === 'none'),
    'self name blocks movement',
  )
  const through = async (selector: string) => {
    const xy = await p.locator(selector).evaluate((e) => {
      const b = e.getBoundingClientRect(),
        x = b.left + b.width / 2,
        y = b.top + b.height / 2
      return { x, y, target: document.elementFromPoint(x, y)?.tagName }
    })
    assert.equal(xy.target, 'CANVAS', selector + ' must pass through')
    const before = moves
    await p.mouse.click(xy.x, xy.y)
    await p.keyboard.press('Escape')
    await p.waitForTimeout(300)
    assert(moves > before)
    assert.equal(await p.locator('.window').count(), 0)
  }
  await through('.tag.self')
  const say = async (text: string) => {
    const input = p.locator('.chat input')
    await input.fill(text)
    await input.press('Enter')
  }
  const self = p.locator('.speech-bubble.self')
  const other = p.locator('.speech-bubble.other')
  const hello = p.locator('.speech-bubble.npc')
  await hello.waitFor()
  const literal = '<b>안녕</b> › 친구들'
  await say(literal)
  await self.waitFor()
  assert.equal(await self.textContent(), literal)
  assert.equal(await self.locator('b').count(), 0)
  const first = await self.elementHandle()
  await p.waitForTimeout(900)
  await say(literal)
  await first.waitForElementState('hidden')
  assert.equal(await self.textContent(), literal)
  await through('.speech-bubble.self')
  const cookie = (
    await fetch(game.url + '/api/register', {
      method: 'POST',
      headers: { origin: game.url, 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'member_echo', password: 'testpass1234' }),
    })
  ).headers
    .get('set-cookie')!
    .split(';')[0]
  const { id } = await (
    await fetch(game.url + '/api/roster', {
      method: 'POST',
      headers: { cookie, origin: game.url, 'content-type': 'application/json' },
      body: JSON.stringify({ name: '메아리', race: 0, job: 1 }),
    })
  ).json()
  const ws = new WebSocket(game.url.replace('http', 'ws') + '/ws?stream=2&id=' + id, {
    origin: game.url,
    headers: { cookie },
  })
  await once(ws, 'open')
  const tell = (text: string) => ws.send(JSON.stringify({ type: 'chat', text }))
  tell('여기 있어!')
  await other.waitFor()
  assert.equal(await other.textContent(), '여기 있어!')
  assert.equal(await other.evaluate((e) => getComputedStyle(e).pointerEvents), 'none')
  const shot = async (name: string) => {
    if (process.env.SPEECH_ARTIFACTS)
      await p.screenshot({ path: process.env.SPEECH_ARTIFACTS + '/' + name + '.png' })
  }
  await shot('speech-desktop')
  await p.setViewportSize({ width: 320, height: 640 })
  await p.waitForTimeout(950)
  tell('아주멀리있는사람도잘보이는지'.repeat(7))
  await say('같이 가자!')
  await p.waitForFunction(() => document.querySelector('.speech-bubble.other')!.textContent!.length > 80)
  await p.waitForTimeout(300)
  for (const bubble of [self, other, hello]) {
    const box = await bubble.boundingBox()
    assert(
      box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 320 && box.y + box.height <= 640,
      JSON.stringify(box),
    )
    const covered = await bubble.evaluate((e) => {
      const r = e.getBoundingClientRect()
      return Array.from(
        document.querySelectorAll('.hud .camtools, .hud .objective, .hud .shortcuts, .hud .status'),
      ).some((node) => {
        const q = node.getBoundingClientRect()
        return q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top
      })
    })
    assert(!covered, 'phone HUD hides ' + (await bubble.getAttribute('class')))
  }
  await shot('speech-phone')
  await self.waitFor({ state: 'hidden', timeout: 7500 })
  await other.waitFor({ state: 'hidden', timeout: 11000 })
  await p.locator('.tag.npc').filter({ hasText: '하늘소' }).click()
  await p.locator('.dialogue .npc-speech').waitFor()
  await shot('speech-dialogue')
  await p.getByRole('button', { name: /부팅등이/ }).click()
  await p.locator('.dialogue .npc-speech').filter({ hasText: 'A:' }).waitFor()
  assert.deepEqual(errors, [])
  ws.close()
  console.log('Speech bubbles, repeated sends, literal text, expiry, movement and dialogue passed.')
} finally {
  await browser.close()
  await ui.close()
  await game.close()
}
