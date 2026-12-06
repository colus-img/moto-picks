import { expect, test } from '@playwright/test'

test('初回アクセス→匿名発行→予想→OTP移行→ランキング', async ({ page, browser }) => {
  await page.goto('/races/race1/predict')
  await page.getByRole('button', { name: 'ログインして予想を表示' }).click()
  await expect(page.getByRole('button', { name: '予想を確定' })).toBeVisible()

  await page.getByRole('button', { name: 'Rider A' }).click()
  await page.getByRole('button', { name: 'Rider B' }).click()
  await page.getByRole('button', { name: 'Rider C' }).click()
  await page.getByRole('button', { name: '予想を確定' }).click()
  await expect(page.locator('p[aria-live="polite"]')).toContainText('保存しました')

  await page.goto('/me')
  const meText = await page.locator('body').innerText()
  const idMatch = meText.match(/ID:\s*(\S+)/)
  expect(idMatch, 'me画面にIDが表示される').not.toBeNull()
  const userId = idMatch![1]

  const otpResult = await page.evaluate(async () => {
    const res = await fetch('/api/auth/otp/issue', { method: 'POST' })
    return res.json() as Promise<{ otp: string }>
  })
  expect(otpResult.otp).toMatch(/^\d{6}$/)

  const ctx2 = await browser.newContext()
  const page2 = await ctx2.newPage()
  await page2.goto('/')
  await page2.evaluate(async ({ id, otp }) => {
    const res = await fetch('/api/auth/otp/claim', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, otp }),
    })
    if (!res.ok) throw new Error(`claim failed: ${res.status}`)
  }, { id: userId, otp: otpResult.otp })

  await page2.goto('/me')
  await expect(page2.locator('body')).toContainText(`ID: ${userId}`)

  await page2.goto('/ranking')
  await expect(page2.locator('h1')).toBeVisible()
  await expect(page2.locator('body')).toContainText('SeedTester')
  await expect(page2.locator('body')).toContainText('122')
  await ctx2.close()
})
