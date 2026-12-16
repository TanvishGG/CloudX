import { test, expect } from '@playwright/test'

for (const width of [1440, 1024, 390])
  test('public homepage, tour and motion at ' + width, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 1024 ? 768 : 900 })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Your server.')
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(1000)
    await page.screenshot({ path: 'test-results/hero' + width + '.png' })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.getByRole('button', { name: 'Pause animation' }).click()
    await expect(page.getByRole('button', { name: 'Play animation' })).toBeVisible()
    await page.getByRole('button', { name: 'Take a tour' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'Connect your server' })).toBeVisible()
    await dialog.getByRole('button', { name: 'Next' }).click()
    await expect(dialog.getByRole('heading', { name: 'Work on remote files' })).toBeVisible()
    await page.screenshot({ path: 'test-results/tour' + width + '.png' })
    await page.keyboard.press('ArrowRight')
    await expect(dialog.getByRole('heading', { name: 'Run your project' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
    await page.getByRole('button', { name: 'Claude', exact: true }).click()
    await expect(page.getByText('https://api.anthropic.com/v1')).toBeVisible()
    await page.waitForTimeout(750)
    await page.screenshot({ path: 'test-results/full' + width + '.png', fullPage: true })
    expect(errors).toEqual([])
  })
test('public links and legal articles load directly, including with scripts disabled', async ({
  request,
  page,
}) => {
  await page.goto('/')
  const links = await page
    .locator('a[href^="/"]')
    .evaluateAll((els) => Array.from(new Set(els.map((el) => el.getAttribute('href')!))))
  for (const route of [
    '/workspace',
    '/providers',
    '/security',
    '/docs',
    '/terms',
    '/cookies',
    '/privacy',
    '/acceptable-use',
  ]) {
    expect(links).toContain(route)
    const r = await request.get(route)
    expect(r.status()).toBe(200)
    const html = await r.text()
    expect(html).toContain('<h1>')
    expect(html).toContain('hi@tanvish.dev')
  }
  expect((await request.get('/not-a-page')).status()).toBe(404)
})
test('mobile navigation, provider selector and reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/')
  await expect(page.getByLabel('Play animation')).toBeVisible()
  await page.getByLabel('Navigation', { exact: true }).click()
  await page.getByRole('link', { name: 'AI providers' }).first().click()
  await expect(page).toHaveURL(/\/providers$/)
  for (const name of ['Gemini', 'OpenAI', 'Claude', 'Custom']) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  }
  await page.getByText('Read setup guide').click()
  await expect(page).toHaveURL(/docs#section-5/)
  await page.getByRole('link', { name: 'Privacy Policy', exact: true }).click()
  await expect(page.locator('h1')).toHaveText('Privacy Policy')
  await expect(page.locator('main')).toContainText('Tanvish Reddy')
  await page.getByRole('link', { name: 'Get started' }).click()
  await expect(page.getByLabel('Full name')).toBeVisible()
})

test('public deep links render with and without client JavaScript', async ({
  page,
  browser,
  baseURL,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  for (const route of ['/security', '/workspace', '/terms', '/cookies', '/acceptable-use']) {
    await page.goto(route)
    await expect(page.locator('main h1')).toBeVisible()
    await expect(page.locator('footer a[href="/privacy"]')).toBeVisible()
  }
  expect(errors).toEqual([])
  const noScript = await browser.newPage({ javaScriptEnabled: false, baseURL })
  try {
    await noScript.goto('/privacy')
    await expect(noScript.locator('h1')).toHaveText('Privacy Policy')
    await expect(noScript.locator('main')).toContainText('Telangana, India')
  } finally {
    await noScript.close()
  }
})

test('wheel motion, skyline depth, anchor navigation and FAQ disclosure', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  await expect(page.locator('html')).toHaveClass(/lenis/)
  await page.mouse.wheel(0, 320)
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(310)
  const depth = await page
    .locator('.hero')
    .evaluate((el) => new DOMMatrix(getComputedStyle(el, '::before').transform).m42)
  expect(depth).toBeGreaterThan(20)
  expect(depth).toBeLessThan(100)
  await expect
    .poll(() => page.locator('.page-progress').evaluate((el) => el.getBoundingClientRect().width))
    .toBeGreaterThan(10)
  await page.getByText('Scroll to explore').click()
  await expect(page).toHaveURL(/#workflow$/)
  await expect
    .poll(() =>
      page.locator('#workflow').evaluate((el) => Math.abs(el.getBoundingClientRect().top)),
    )
    .toBeLessThan(3)
  await expect(page.locator('#workflow')).toHaveCSS('opacity', '1')
  await page.screenshot({ path: 'test-results/workflow.png' })
  const faq = page.locator('.faq details').first()
  await faq.locator('summary').click()
  await expect(faq.locator('p')).toBeVisible()
  await expect(faq).toHaveCSS('opacity', '1')
  await faq.locator('summary').click()
  await expect(faq.locator('p')).toBeHidden()
})

test('guide navigation tracks the reading position and respects motion preferences', async ({
  page,
}) => {
  await page.goto('/docs')
  const link = page.locator('.reading aside a[href="#section-5"]')
  await link.click()
  await expect(link).toHaveAttribute('aria-current', 'location')
  await expect(page.locator('#section-5')).toHaveCSS('opacity', '1')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('html')).not.toHaveClass(/lenis/)
  await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'auto')
  await expect(page.locator('.waiting')).toHaveCount(0)
  await page.goto('/privacy#section-3')
  await expect(page.locator('.reading aside a[href="#section-3"]')).toHaveAttribute(
    'aria-current',
    'location',
  )
})
