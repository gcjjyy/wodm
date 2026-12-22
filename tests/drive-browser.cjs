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
    const url = 'http://127.0.0.1:8824/'
    const { token, id } = JSON.parse(fs.readFileSync(process.env.WODM_DATA + '/test.json', 'utf8'))
    await p.context().addCookies([{ name: 'wodm', value: token, url }])
    await p.addInitScript((id) => sessionStorage.setItem('wodm.active', id), id)
    await p.goto(url)
    await p.locator('[name=username]').fill('drivetest')
    await p.locator('[name=password]').fill('testpass1234')
    await p.locator('[name=repeat]').fill('testpass1234')
    await p.locator('.accessGo').click()
    await p.locator('.tag.npc').first().waitFor()
    await p.keyboard.press('m')
    await p.locator('.drivePass summary').click()
    await shot('drive-entry')
    await p.getByRole('button', { name: '영번 드라이브 입장' }).click()
    const obj = p.locator('.objective')
    await obj.filter({ hasText: '경비기 공격' }).waitFor()
    await shot('drive-guards')
    const fight = async (label) => {
      await obj.filter({ hasText: label }).waitFor({ timeout: 35000 })
      await obj.click()
    }
    await fight('경비기 공격')
    await p
      .locator('.tag')
      .filter({ hasText: '절단기' })
      .or(p.locator('.tag').filter({ hasText: '추적기' }))
      .first()
      .waitFor()
    await p.waitForFunction(
      () =>
        [...document.querySelectorAll('.tag')].filter((e) => /절단기|추적기/.test(e.innerText)).length === 1,
      null,
      { timeout: 30000 },
    )
    await fight('경비기 두')
    await fight('영번 감시자 공격')
    await p.locator('.fieldAlert').waitFor({ timeout: 20000 })
    await shot('drive-telegraph')
    await obj.filter({ hasText: '동력 장치 파괴' }).waitFor({ timeout: 60000 })
    await shot('drive-shield')
    await obj.click()
    await p.waitForFunction(
      () => [...document.querySelectorAll('.tag')].filter((e) => /동력 장치/.test(e.innerText)).length === 1,
      null,
      { timeout: 30000 },
    )
    await obj.click()
    await fight('과열된')
    await obj.filter({ hasText: '복구 성공' }).waitFor({ timeout: 65000 })
    await obj.click()
    await p.locator('.drivePass').filter({ hasText: '복구 1회' }).waitFor()
    await shot('drive-clear')
    assert.deepEqual(errors, [])
    console.log('raid browser passed')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
