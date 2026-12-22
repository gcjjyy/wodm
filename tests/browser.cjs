const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
require('node:fs').mkdirSync(process.env.ARTIFACTS || 'artifacts', { recursive: true })
;(async () => {
  const browser = await chromium.launch({
    headless: false,
    args: [
      '--no-sandbox',
      '--enable-webgl',
      '--use-gl=angle',
      '--use-angle=gl',
      '--ignore-gpu-blocklist',
      '--disable-vulkan',
      '--disable-dev-shm-usage',
    ],
    executablePath: process.env.CHROME_BIN,
  })
  try {
    const open = async (w, h) => {
      let p = await browser.newPage({ viewport: { width: w, height: h } })
      p.on('pageerror', (e) => {
        console.error(e)
        process.exitCode = 1
      })
      p.on('console', (x) => {
        if (x.type() === 'error') console.error(x.text())
      })
      await p.goto(process.env.TEST_ORIGIN || 'http://127.0.0.1:8824/')
      await require('./sign-in.cjs')(p)
      await p.getByRole('button', { name: '인간', exact: true }).waitFor({ timeout: 20000 })
      await p.waitForTimeout(1500)
      return p
    }
    const shot = (p, name) =>
      p.screenshot({ path: (process.env.ARTIFACTS || 'artifacts') + '/' + name + '.png', timeout: 25000 })
    const p = await open(1440, 900)
    await shot(p, 'create')
    assert.equal(await p.locator('.jobs button:enabled').count(), 8)
    await p.getByRole('button', { name: '엘프', exact: true }).click()
    assert.equal(await p.locator('.jobs button:enabled').count(), 6)
    assert.ok(await p.getByRole('button', { name: '차폐기사', exact: true }).isDisabled())
    assert.equal(await p.locator('.jobs button[aria-pressed=true]:enabled').count(), 1)
    await p.getByRole('button', { name: '용인', exact: true }).click()
    assert.equal(await p.locator('.jobs button:enabled').count(), 5)
    await p.getByRole('button', { name: '명령술사', exact: true }).click()
    await p.waitForTimeout(500)
    await shot(p, 'dragon')
    const enter = async (page, name) => {
      await page.locator('input[name=name]').fill(name)
      await page.getByRole('button', { name: '박물관 입장' }).click()
      await page.locator('.game').waitFor({ timeout: 20000 })
    }
    const id = Date.now().toString().slice(-6)
    await enter(p, '모험' + id)
    await p.waitForTimeout(1700)
    await shot(p, 'town')
    const m = await open(390, 844)
    await shot(m, 'mobile')
    await m.getByRole('button', { name: '종족별 직업표' }).click()
    assert.equal(await m.locator('.careerRow button').count(), 44)
    await shot(m, 'careers')
    await m.getByRole('button', { name: '인간 차폐기사' }).click()
    await enter(m, '새벽' + id)
    await m.waitForTimeout(1000)
    await shot(m, 'mobilegame')
    await p.bringToFront()
    await p
      .locator('.tag')
      .filter({ hasText: '새벽' + id })
      .first()
      .waitFor()
    await m.close()
    for (const [key, name] of [
      ['j', '의뢰 수첩'],
      ['g', '모임과 성채'],
      ['b', '부팅 디스켓'],
      ['t', '제작'],
    ]) {
      await p.keyboard.press(key)
      await p.locator('.window').filter({ hasText: name }).waitFor({ timeout: 5000 })
      if (key === 'j') {
        await p.getByRole('button', { name: '전시실', exact: true }).click()
        await p.locator('.exBallot').waitFor({ timeout: 3000 })
        await shot(p, 'exhibit')
      }
      await p.keyboard.press('Escape')
    }
    await p.keyboard.press('m')
    assert.equal(await p.locator('.destinations button').count(), 18)
    await shot(p, 'map')
    await p
      .locator('.destinations')
      .getByRole('button', { name: /공명 회랑/ })
      .click()
    await p.locator('.boundary').click({ timeout: 180000 })
    await p.locator('.zone').filter({ hasText: '공명 회랑' }).waitFor({ timeout: 130000 })
    await p.keyboard.press('m')
    await p
      .locator('.destinations')
      .getByRole('button', { name: /0번 트랙/ })
      .click()
    await p.getByRole('button', { name: '통로 건너기' }).click({ timeout: 240000 })
    await p.locator('.zone').filter({ hasText: '0번 트랙' }).waitFor()
    await p.waitForTimeout(1000)
    await shot(p, 'dungeon')
    await p.keyboard.press('m')
    await p
      .locator('.destinations')
      .getByRole('button', { name: /부팅 정원/ })
      .first()
      .click()
    await p.getByRole('button', { name: '통로 건너기' }).click()
    await p.locator('.zone').filter({ hasText: '부팅 정원' }).waitFor()
    await shot(p, 'garden')
    await p.keyboard.press('Space')
    await p.waitForTimeout(1000)
    await p.keyboard.press('1')
    await p.waitForTimeout(4200)
    await shot(p, 'fight')
    await p.locator('.objective').filter({ hasText: '1/3' }).waitFor({ timeout: 10000 })
    assert.ok((await p.locator('.game').innerText()).includes('부팅 정원'))
    await p.reload()
    await p.locator('.game').waitFor({ timeout: 15000 })
    console.log('browser pass')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
