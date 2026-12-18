import { access, cp, mkdir, readFile, rm } from 'node:fs/promises'

const dist = new URL('../dist/', import.meta.url)
const destination = new URL('../infra/app/.artifacts/site/', import.meta.url)
for (const file of ['index.html', '404.html']) {
  await access(new URL(file, dist))
}
if (!(await readFile(new URL('index.html', dist), 'utf8')).includes('data-prerender-path="/"')) {
  throw new Error('Build the prerendered site first.')
}
await rm(destination, { recursive: true, force: true })
await mkdir(destination, { recursive: true })
await cp(dist, destination, { recursive: true })
console.log('Staged dist/ in infra/app/.artifacts/site/.')
