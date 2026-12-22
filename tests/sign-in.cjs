module.exports = async (p, user = 'test' + Math.random().toString(36).slice(2)) => {
  await p.getByRole('button', { name: '회원가입', exact: true }).click()
  await p.locator('[name=username]').fill(user)
  await p.locator('[name=password]').fill('testpass1234')
  await p.locator('[name=repeat]').fill('testpass1234')
  await p.locator('.accessGo').click()
  await p.locator('.creator').waitFor()
}
