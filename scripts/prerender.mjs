import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { render } from '../dist/server/entry-server.js'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const template = await readFile(join(dist, 'index.html'), 'utf8')
const routes = JSON.parse(await readFile(new URL('../ssr-routes.json', import.meta.url), 'utf8'))
if (!Array.isArray(routes) || !routes.includes('/') || new Set(routes).size !== routes.length) {
  throw new Error('ssr-routes.json must be an array of unique routes including /.')
}

for (const path of routes) {
  if (typeof path !== 'string' || !/^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*)?$/.test(path)) {
    throw new Error(`Invalid prerender route: ${String(path)}`)
  }
  const response = await render(path, template)
  if (!response.ok) throw new Error(`Prerender failed for ${path} with status ${response.status}`)
  const html = await response.text()
  const files = path === '/' ? ['index.html'] : [`${path.slice(1)}.html`, `${path.slice(1)}/index.html`]
  for (const file of files) {
    const destination = join(dist, file)
    await mkdir(dirname(destination), { recursive: true })
    await writeFile(destination, html)
  }
  console.log(`Prerendered ${path}.`)
}
await rm(join(dist, 'server'), { recursive: true, force: true })
