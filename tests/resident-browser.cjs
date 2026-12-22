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
    const p = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    const shot = async (name) => {
      await p.waitForTimeout(350)
      await p.screenshot({ path: dir + '/' + name + '.png' })
    }
    p.setDefaultTimeout(22000)
    await p.goto('http://127.0.0.1:8825/')
    await require('./sign-in.cjs')(p)
    const button = (name, root = p) => root.getByRole('button', { name })
    const panel = p.locator('.window')
    const close = () => button('닫기', panel).first().click()
    await p.locator('input[name=name]').fill('길잡이' + String(Date.now()).slice(-6))
    await button('박물관 입장').click()
    await p.locator('.tag.npc').first().waitFor()
    await p.setViewportSize({ width: 1280, height: 800 })
    await shot('town-village')
    await p.locator('.tag.npc').first().click()
    await shot('town-curator')
    await close()
    await p.setViewportSize({ width: 390, height: 844 })
    await shot('town-sunny-phone')
    await p.locator('.zone').tap()
    await p.locator('.residentDot').first().tap()
    await shot('resident-map')
    await p.locator('.atlasGo').tap()
    await p.locator('.walkTalk').waitFor()
    await close()
    await button('주민 찾기').first().tap()
    await button(/시간제 노점/, panel).tap()
    if (await button(/노점으로 걷기/).count()) {
      await button(/노점으로 걷기/).tap()
      await panel.locator('h2').filter({ hasText: '시간제 노점' }).waitFor()
    }
    if (await panel.locator('.campPanel .gold').count()) {
      await panel.locator('.campPanel .gold').tap()
      await button(/이번 영업 구매 완료/).waitFor()
    }
    await shot('resident-booth')
    await button(/개인 상점 열기/).tap()
    await panel.getByText(/개인 상점 · 내 등록/).waitFor()
    assert.deepEqual(errors, [])
    console.log('touch resident, timed shop and personal stall pass')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
