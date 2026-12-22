const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const dir = process.env.ARTIFACTS || 'artifacts'
fs.mkdirSync(dir, { recursive: true })
;(async () => {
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
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    const shot = async (name) => {
      await p.waitForTimeout(350)
      await p.screenshot({ path: dir + '/' + name + '.png' })
    }
    p.setDefaultTimeout(14000)
    const sent = [],
      frames = []
    p.on('websocket', (socket) => {
      socket.on('framesent', ({ payload }) => sent.push(JSON.parse(payload)))
      socket.on('framereceived', ({ payload }) => {
        const { me, now } = JSON.parse(payload)
        if (me) frames.push({ ...me, now })
      })
    })
    const button = (name, root = p) => root.getByRole('button', { name, exact: true })
    const panel = p.locator('.window')
    const waitUntil = async (condition) => {
      for (let i = 0; i < 100; i++) {
        if (condition()) return
        await p.waitForTimeout(100)
      }
      assert.fail('Timed out: ' + String(condition))
    }
    await p.goto('http://127.0.0.1:8824/')
    await require('./sign-in.cjs')(p)
    await button('헤드헌터').click()
    await p.locator('input[name=name]').fill('사냥꾼' + String(Date.now()).slice(-7))
    await button('박물관 입장').click()
    await p.locator('.tag.npc').first().waitFor()
    await p.waitForTimeout(450)
    for (const sel of ['.status strong', '.tag.self']) {
      const b = await p.locator(sel).boundingBox()
      await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
      await p.waitForTimeout(200)
      assert.equal(await panel.count(), 0, sel + ' opened a window')
    }
    await p.keyboard.press('Escape')
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [844, 390],
      [1024, 768],
      [1182, 720],
      [1440, 900],
      [1280, 800],
    ]) {
      await p.setViewportSize({ width, height })
      const boxes = await p.evaluate(() =>
        ['.wodmOrb-hp', '.hotbar', '.wodmOrb-mp', '.chat', '.actions'].map((s) =>
          document.querySelector(s)?.getBoundingClientRect().toJSON(),
        ),
      )
      const [hp, bar, mp, chat, menu] = boxes
      assert.ok(hp && mp && bar, 'two orbs around the bar')
      assert.ok(
        hp.left >= 0 && mp.right <= width + 1 && hp.x < bar.x && mp.x > bar.x && bar.bottom <= height,
        'controls stay in bounds at ' + width,
      )
      assert.ok(chat.right <= hp.x + 1 || chat.bottom <= hp.y + 1, 'chat overlaps HP ' + width)
      assert.ok(menu.left >= mp.right - 1 || menu.bottom <= mp.y + 1, 'menu overlaps MP ' + width)
      if ([390, 1280, 844].includes(width)) await shot('controls-' + width)
    }
    await p.keyboard.press('k')
    await panel.filter({ hasText: '단축키' }).waitFor()
    await shot('skills')
    await button('탐색탄 단축키 변경', panel).click()
    await p.keyboard.press('9')
    await waitUntil(() => frames.at(-1).keys === '923456F')
    await button('자기 그물 단축키 변경', panel).click()
    await shot('rebind')
    await button('9 키 지정', panel).click()
    await waitUntil(() => frames.at(-1).keys === '293456F')
    await p.keyboard.press('Escape')
    await p.reload()
    await p.locator('.tag.npc').first().waitFor()
    await button('탐색탄').locator('b').filter({ hasText: '2' }).waitFor()
    await p.keyboard.press('Enter')
    const before = sent.length
    await p.keyboard.type('92')
    assert.equal(await p.locator('.chat input').inputValue(), '92')
    assert.equal(sent.length, before, 'typing sends no skill')
    await p.keyboard.press('Enter')
    await p.keyboard.press('m')
    await p.locator('.destinations button').filter({ hasText: '부팅 정원' }).first().click()
    await p.locator('.zone').filter({ hasText: '부팅 정원' }).waitFor()
    await p.keyboard.down('d')
    await p.keyboard.press('2')
    await waitUntil(() => frames.some((f) => f.cds[0] > f.now && f.intent?.type === 'drive' && f.target))
    await p.keyboard.up('d')
    assert.equal(sent.filter((s) => s.type === 'skill').at(-1).index, 0)
    await waitUntil(() => sent.some((s) => s.type === 'release'))
    await waitUntil(() => frames.at(-1).now >= frames.at(-1).skillAt)
    await p.keyboard.press('9')
    await waitUntil(() => frames.some((f) => f.cds[1] > f.now))
    await shot('moving-shot')
    await p.keyboard.press('Escape')
    await p.setViewportSize({ width: 390, height: 844 })
    await button('기술').click()
    await button('기본값 복원', panel).click()
    await waitUntil(() => frames.at(-1).keys === '123456F')
    await shot('skills-phone')
    assert.deepEqual(errors, [])
    console.log(
      'self click-through, orbs, 7 viewports, per-hero rebinding, typing, shooting + walking, reset pass',
    )
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
