import { readFile, writeFile } from 'node:fs/promises'
import { renderToString } from 'react-dom/server'
import { Site } from '@/app/(site)/layout'
import { pageTitles, htmlFile } from '@/shared/routes'

const template = await readFile('dist/index.html', 'utf8')
for (const [path, title] of Object.entries(pageTitles)) {
  const markup = renderToString(<Site path={path} />)
  const document = template
    .replace('<div id="root"></div>', () => '<div id="root">' + markup + '</div>')
    .replace(
      /<title>.*?<\/title>/,
      '<title>' + title + (path === '/' ? '' : ' · CloudX') + '</title>',
    )
    .replace(
      '</head>',
      (path === '/'
        ? '<link rel="preload" as="image" type="image/webp" href="/skyline-mobile.webp" media="(max-width: 700px)">' +
          '<link rel="preload" as="image" type="image/webp" href="/skyline.webp" media="(width > 700px)">'
        : '') + '</head>',
    )
  await writeFile('dist/' + htmlFile(path), document)
}
await writeFile(
  'dist/account.html',
  template.replace('</head>', '<meta name="robots" content="noindex"></head>'),
)
