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
    const p = await browser.newPage({ hasTouch: true, viewport: { width: 1280, height: 800 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    const shot = async (name) => {
      await p.waitForTimeout(350)
      await p.screenshot({ path: dir + '/' + name + '.png' })
    }
    p.setDefaultTimeout(26000)
    await p.goto('http://127.0.0.1:8824/')
    await require('./sign-in.cjs')(p)
    const button = (name, root = p) => root.getByRole('button', { name })
    const panel = p.locator('.window')
    const close = () => button('닫기', panel).first().click()
    await p.locator('input[name=name]').fill('길잡이' + String(Date.now()).slice(-6))
    await button('박물관 입장').click()
    await p.locator('.tag.npc').first().waitFor()
    await p.setViewportSize({ width: 390, height: 844 })
    const q = await browser.newPage({ hasTouch: true, viewport: { width: 360, height: 780 } })
    q.on('pageerror', (e) => errors.push(e.message))
    await q.goto('http://127.0.0.1:8824/')
    await require('./sign-in.cjs')(q)
    const member = '기록관' + String(Date.now()).slice(-6)
    await q.locator('input[name=name]').fill(member)
    await button('박물관 입장', q).click()
    await q.locator('.tag.npc').first().waitFor()
    await p.keyboard.press('g')
    await p.getByLabel('초대할 캐릭터 이름').fill(member)
    await button(/^초대$/, panel).click()
    await q.locator('.invitation').click()
    await button('수락', q.locator('.socInvite')).click()
    await button('파티 탈퇴', q).waitFor()
    await panel.getByText(member, { exact: false }).first().waitFor()
    await shot('party-phone')
    await close()
    await q.keyboard.press('Escape')
    await p.locator('.zone').tap()
    await p.locator('.partyDot').filter({ hasText: member }).waitFor()
    await p.locator('.atlasList button').filter({ hasText: '피시키드' }).tap()
    await p.locator('.mapShare').tap()
    await q.locator('.zone').tap()
    await q.locator('.mapPin').waitFor()
    await q.screenshot({ path: dir + '/party-pin.png' })
    await q.locator('.mapPin').tap()
    await q.locator('.walking').waitFor({ state: 'hidden' })
    await q.locator('.zone').tap()
    await q.locator('.atlasList button').filter({ hasText: '피시키드' }).tap()
    await q
      .locator('.atlasGo')
      .filter({ hasText: /[01]m 이동/ })
      .waitFor()
    assert.deepEqual(errors, [])
    console.log('two phone screens joined a party')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
