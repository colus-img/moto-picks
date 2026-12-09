import { existsSync, readFileSync } from 'node:fs'

export interface BuildFs {
  readFile: (path: string) => string
  exists: (path: string) => boolean
}

export function checkBuild(fs: BuildFs): string[] {
  const errors: string[] = []
  const bundle = fs.readFile('dist/index.js')
  if (!bundle.includes('scheduled')) errors.push('scheduled export missing from dist/index.js')
  if (bundle.includes('git+ssh')) errors.push('git+ssh found in dist/index.js')
  if (!fs.exists('dist/app.css')) errors.push('dist/app.css missing')
  const wrangler = fs.readFile('wrangler.toml')
  if (!wrangler.includes('[assets]')) errors.push('[assets] missing from wrangler.toml')
  return errors
}

if (process.argv[1]?.endsWith('build-checks.ts')) {
  const errors = checkBuild({
    readFile: (path) => readFileSync(path, 'utf8'),
    exists: (path) => existsSync(path),
  })
  if (errors.length > 0) {
    console.error(errors.join('\n'))
    process.exit(1)
  }
  console.log('build checks passed')
}
