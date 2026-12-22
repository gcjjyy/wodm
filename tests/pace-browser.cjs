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
    const p = await browser.newPage({ hasTouch: true, viewport: { width: 960, height: 640 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    const shot = async (name) => {
      await p.waitForTimeout(350)
      await p.screenshot({ path: dir + '/' + name + '.png' })
    }
    p.setDefaultTimeout(150000)
    await p.goto('http://127.0.0.1:8824/')
    await require('./sign-in.cjs')(p)
    const button = (name, root = p) => root.getByRole('button', { name })
    const panel = p.locator('.window')
    await p.locator('input[name=name]').fill('길잡이' + String(Date.now()).slice(-6))
    await button('박물관 입장').click()
    await p.locator('.tag.npc').first().waitFor()
    const pace = p.locator('.walking')
    const zone = p.locator('.zone')
    await p.keyboard.press('j')
    await panel.locator('.qGo button').last().click()
    await pace.filter({ hasText: '달리기' }).waitFor()
    assert.match(await zone.innerText(), /중앙홀/)
    await p.keyboard.down('Shift')
    await pace.filter({ hasText: '걷기' }).waitFor({ timeout: 5000 })
    await shot('quest-walk')
    await p.keyboard.up('Shift')
    await pace.filter({ hasText: '달리기' }).waitFor({ timeout: 5000 })
    await zone.filter({ hasText: '부팅 정원' }).waitFor()
    await button('통로 건너기', panel).waitFor()
    assert.match(await zone.innerText(), /부팅 정원/)
    await button('통로 건너기', panel).click()
    await zone.filter({ hasText: '0번 트랙' }).waitFor({ timeout: 7000 })
    await p.keyboard.press('r')
    await button('통로 건너기', panel).click()
    await pace.filter({ hasText: '달리기' }).waitFor({ timeout: 7000 })
    assert.match(await zone.innerText(), /부팅 정원/)
    await p.keyboard.press('Escape')
    await pace.waitFor({ state: 'hidden', timeout: 5000 })
    assert.deepEqual(errors, [])
    console.log('Journal route, Shift, dungeon gates, return and cancellation passed')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
