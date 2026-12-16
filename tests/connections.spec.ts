import { test, expect } from '@playwright/test'
import { buildSync } from 'esbuild'
import { resolve } from 'node:path'

// Exercise the actual connections screen in isolation. No account, network or secrets.
const screen = buildSync({
  stdin: {
    resolveDir: resolve('apps/web'),
    loader: 'tsx',
    contents: `
      import {createRoot} from 'react-dom/client'
      import {useState} from 'react'
      import {ConnectionHome} from './Connections'
      const saved=[
        {id:'one',label:'Development',kind:'ssh',host:'dev.example.org',port:2222,username:'builder',root:'/srv/app'},
        {id:'two',label:'Build host',kind:'ssh',host:'ci.example.org',port:22,username:'ci',root:''},
        {id:'three',label:'Personal',kind:'ai',provider:'gemini',model:'gemini-2.5-flash',route:'direct'},
        {id:'four',label:'Local model',kind:'ai',provider:'custom',endpoint:'127.0.0.1:8000',model:'local',route:'ssh'}
      ]
      function Screen(){
        const [pending,pick]=useState('')
        const [action,report]=useState('')
        return <div className="ide"><div className="panels"><nav/><ConnectionHome
          vault={{created:true,unlocked:true,saved}}
          actions={{pending,configure:pick,connect:(server,root)=>report([server.id,root,pending].join('|'))}}/>
          </div><output>{action}</output></div>
      }
      createRoot(document.body).render(<Screen/>)
    `,
  },
  bundle: true,
  write: false,
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
}).outputFiles[0].text
test('saved servers and API configurations are direct actions without a credentials menu', async ({
  page,
}) => {
  await page.addStyleTag({ path: 'apps/web/style.css' })
  await page.addStyleTag({ path: 'apps/web/ide.css' })
  await page.addScriptTag({ content: screen })
  const dev = page.getByRole('button', { name: /Development.*Connect/ })
  await expect(dev).toContainText('builder@dev.example.org:2222 · /srv/app')
  await expect(page.locator('select')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/saved.png' })
  await dev.click()
  await expect(page.locator('output')).toHaveText('one|/srv/app|')
  await page.getByRole('button', { name: /Personal.*Use next/ }).click()
  await page.getByRole('button', { name: /Build host.*Connect/ }).click()
  await expect(page.locator('output')).toHaveText('two||three')
  await page.setViewportSize({ width: 360, height: 800 })
  await page.screenshot({ path: 'test-results/saved-mobile.png' })
  expect(
    await page.evaluate(
      () =>
        document.querySelector('.connection-home')!.scrollWidth <=
        document.querySelector('.connection-home')!.clientWidth,
    ),
  ).toBe(true)
  await page.getByRole('button', { name: 'Change folder for Development' }).click()
  await page.getByLabel('Remote folder for Development').fill('/srv/other')
  await dev.click()
  await expect(page.locator('output')).toHaveText('one|/srv/other|three')
})
