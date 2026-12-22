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
    p.setDefaultTimeout(26000)
    await p.goto('http://127.0.0.1:8824/')
    const button = (name, root = p) => root.getByRole('button', { name })
    await p.locator('.access').waitFor()
    assert.equal(await p.locator('.creator').count(), 0)
    await shot('signin')
    await p.setViewportSize({ width: 390, height: 844 })
    await shot('phone13')
    await require('./sign-in.cjs')(p, 'player13')
    await shot('create13')
    await p.setViewportSize({ width: 1280, height: 800 })
    await shot('creator13')
    await p.locator('input[name=name]').fill('탐험가')
    await button('박물관 입장').click()
    await p.locator('.tag.npc').first().waitFor()
    await p.waitForTimeout(3000)
    await shot('normal13')
    await button('원경 보기').click()
    await shot('panorama13')
    await button('왼쪽 회전').click()
    await button('왼쪽 회전').click()
    await shot('east13')
    await p.evaluate(() => sessionStorage.clear())
    await p.reload()
    await button('로그아웃').click()
    await p.locator('[name=username]').fill('player13')
    await p.locator('[name=password]').fill('testpass1234')
    await p.locator('.accessGo').click()
    await button('캐릭터 삭제').click()
    await p.locator('.erase input').fill('다른이름')
    assert(await button('영구 삭제').isDisabled())
    await p.locator('.erase input').fill('탐험가')
    await shot('delete13')
    await button('영구 삭제').click()
    await p.locator('input[name=name]').waitFor()
    assert.deepEqual(errors, [])
    console.log('access, play, panorama, logout, login, deletion ok')
  } finally {
    await browser.close()
  }
})()
