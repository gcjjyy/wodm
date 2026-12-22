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
    p.setDefaultTimeout(240000)
    await p.goto('http://127.0.0.1:8824/')
    await require('./sign-in.cjs')(p)
    const button = (name, root = p) => root.getByRole('button', { name })
    const panel = p.locator('.window')
    const close = () => button('닫기', panel).first().click()
    await p.locator('input[name=name]').fill('길잡이' + String(Date.now()).slice(-6))
    await button('박물관 입장').click()
    await p.locator('.tag.npc').first().waitFor()
    await shot('town-main')
    const walker = p.locator('.tag.walker:visible').first()
    await walker.waitFor({ timeout: 24000 })
    await walker.evaluate((e) => e.click())
    await p.locator('.walkTalk').waitFor()
    await close()
    await button('주민 찾기').first().click()
    await shot('town-directory')
    await panel.locator('.districts button').last().click()
    await panel.getByText('장비 공방', { exact: true }).waitFor()
    await close()
    await button('전체 메뉴').click()
    await p.locator('.menuSearch').fill('강화')
    assert.equal(await p.locator('.menuItems button').count(), 1)
    await shot('town-filter')
    await p.locator('.menuItems button').first().click()
    await close()
    await button('주민 찾기').first().click()
    await button(/Moonlord/, panel).click()
    await p.locator('.boundary').click({ timeout: 180000 })
    await panel.locator('h2').filter({ hasText: 'Moonlord' }).waitFor()
    await close()
    await p.keyboard.press('r')
    await p.locator('.zone').filter({ hasText: '중앙홀' }).waitFor()
    await p.setViewportSize({ width: 390, height: 844 })
    await shot('town-return')
    assert.deepEqual(errors, [])
    console.log('walker, service, filter, risk warning, relocated NPC and return pass')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
