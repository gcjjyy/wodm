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
    await p.goto('http://127.0.0.1:8825/')
    await require('./sign-in.cjs')(p)
    const button = (name, root = p) => root.getByRole('button', { name })
    const panel = p.locator('.window')
    const close = () => button('닫기', panel).first().click()
    await p.locator('input[name=name]').fill('길잡이' + String(Date.now()).slice(-6))
    await button('박물관 입장').click()
    await p.locator('.tag.npc').first().waitFor()
    await p.keyboard.press('m')
    await p.locator('.atlasList button').filter({ hasText: '피시키드' }).click()
    await shot('atlas-hall')
    await p.locator('.atlasGo').click()
    await panel.locator('h2').filter({ hasText: '피시키드' }).waitFor()
    await close()
    await p.keyboard.press('u')
    await button(/^제작$/, panel).click()
    await p.locator('.gearRack button').nth(1).click()
    await p.locator('.gearDiff').first().waitFor()
    await shot('atlas-craft')
    await p.locator('.findMat').filter({ hasText: '부팅 정원' }).first().click()
    const task = p.locator('.trackResource button').first()
    await task.waitFor()
    if ((await task.innerText()).includes('이동')) await task.click()
    await button(/채집하기/, p.locator('.trackResource')).click()
    await task.filter({ hasText: '귀환' }).waitFor()
    await p.setViewportSize({ width: 390, height: 844 })
    await p.keyboard.press('m')
    await p.locator('.atlasList button').filter({ hasText: '새싹 초소' }).click()
    await shot('atlas-phone')
    await p.locator('.atlasGo').click()
    await button('의뢰 수락').click()
    await button('가까운 적 공격').waitFor()
    await button(/앰풀 .*개 구매/, panel).click()
    await button('오늘 보급 완료').waitFor()
    await shot('atlas-supply')
    await close()
    await task.click()
    await p.locator('.zone').filter({ hasText: '중앙홀' }).waitFor()
    await panel.locator('.gearDiff').waitFor()
    assert.equal(await panel.locator('.findMat').count(), 0)
    assert.deepEqual(errors, [])
    console.log('map NPC, recipe, gathering, camp, shop, return pass')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
