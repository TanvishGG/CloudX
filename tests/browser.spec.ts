import { test, expect } from '@playwright/test'

for (const width of [1440, 390])
  test('sign-in and registration at ' + width, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: 'test-results/signin-' + width + '.png', fullPage: true })
    await page.getByRole('button', { name: 'Sign up' }).click()
    await expect(page.getByLabel('Full name')).toBeVisible()
    await page.getByLabel('Email address').fill('invalid')
    await page.getByRole('button', { name: 'Create account' }).click()
    expect(
      await page.getByLabel('Email address').evaluate((e: HTMLInputElement) => e.validity.valid),
    ).toBeFalsy()
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await page.getByRole('button', { name: 'Toggle theme' }).click()
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
    expect(errors).toEqual([])
  })
test('denies unauthenticated sessions, invalid CSRF and unsolicited OAuth', async ({
  request,
  baseURL,
}) => {
  expect((await request.get('/api/vault')).status()).toBe(401)
  expect(
    (
      await request.post('/api/remote/connect', { data: {}, headers: { Origin: baseURL! } })
    ).status(),
  ).toBe(401)
  expect(
    (
      await request.post('/api/auth/request', {
        data: {},
        headers: { Origin: 'https://other.invalid' },
      })
    ).status(),
  ).toBe(403)
  const callback = await request.get('/api/auth/google/callback?state=no&code=no', {
    maxRedirects: 0,
  })
  expect(callback.headers().location).toBe('/login?error=google')
  const home = await request.get('/')
  expect(home.headers()['content-security-policy']).toContain("frame-ancestors 'none'")
  expect((await request.get('/.env')).status()).toBe(404)
})
test('unconfigured providers fail closed', async ({ request, page }) => {
  const { smtp, google } = await (await request.get('/api/auth/me')).json()
  await page.goto('/login')
  if (!google) {
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toHaveCount(0)
  }
  if (!smtp) {
    await page.getByLabel('Email address').fill('test@example.com')
    await page.getByRole('button', { name: 'Continue with email' }).click()
    await expect(page.getByRole('alert')).toContainText('unavailable')
  }
})
