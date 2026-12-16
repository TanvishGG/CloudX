import { expect, test } from '@playwright/test'
import { buildSync } from 'esbuild'
import { resolve } from 'node:path'
const client = buildSync({
  stdin: {
    loader: 'tsx',
    resolveDir: resolve('apps/web'),
    contents: `
    import { createRoot } from 'react-dom/client'
    import { Assistant,AgentThread } from './Assistant'
    const root=createRoot(document.body)
    function panel(child){root.render(<main className="ide"><aside className="right" style={{height:'100vh'}}>{child}</aside></main>)}
    panel(<Assistant paths={['src/app.ts','src/view.tsx']} profile={{model:'gemini-2.5-flash',base:'https://generativelanguage.googleapis.com'}}/>)
    window.review=()=>panel(<div className="assistant"><div className="result">
      <AgentThread plan={{
        task:'Fix the total and verify the calculation.',rounds:['Updated **sum** to add both inputs.'],mode:'Agent',
        changes:[{path:'src/math.ts',round:1,status:'applied',automatic:true,digest:'first'}],
        commands:[{command:'npm test',status:'pending',round:1,digest:'second'}]
      }} logs={{}} decide={(action,digest)=>document.title=action+digest} />
    </div></div>)
  `,
  },
  bundle: true,
  write: false,
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
}).outputFiles[0].text
test('agent controls, task scope, context, narrow layout and manual command review', async ({
  page,
}) => {
  await page.addStyleTag({ path: 'apps/web/style.css' })
  await page.addStyleTag({ path: 'apps/web/ide.css' })
  await page.addScriptTag({ content: client })
  const panel = page.locator('.assistant')
  const toggle = page.getByRole('switch', { name: 'Auto-approve' })
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await page.getByRole('button', { name: 'Plan', exact: true }).click()
  await expect(toggle).toHaveCount(0)
  await page.getByRole('button', { name: 'Fix and verify' }).click()
  await expect(page.getByLabel('Task', { exact: true })).toHaveValue(/fix a bug/)
  await toggle.click()
  await expect(page.getByText(/all shell commands/)).toBeVisible()
  await page.getByLabel('Maximum agent steps').selectOption('12')
  await page.getByRole('button', { name: 'Files', exact: true }).click()
  await page.getByLabel('src/app.ts').check()
  await page.getByRole('button', { name: 'Files', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Remove src/app.ts' })).toBeVisible()
  await panel.screenshot({ path: 'test-results/agent.png' })
  await page.setViewportSize({ width: 360, height: 720 })
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.evaluate('window.review()')
  await expect(page.getByText('Auto-applied')).toBeVisible()
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
  await panel.screenshot({ path: 'test-results/review.png' })
  await page.getByRole('button', { name: 'Run command' }).click()
  await expect(page).toHaveTitle('acceptsecond')
})
