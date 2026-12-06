import { defineConfig, type Plugin } from 'vite'
import build from '@hono/vite-build/cloudflare-workers'
import devServer from '@hono/vite-dev-server'
import { createRequire } from 'node:module'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const require = createRequire(import.meta.url)
// stylus ships no type declarations; load it untyped to avoid a new @types dep.
const stylus = require('stylus') as { render: (source: string, options: object, cb: (err: Error | null, css: string) => void) => void }
import { slmPlugin } from './scripts/slm-plugin.js'

// @hono/vite-build forces build.ssr + a virtual JS entry, so a `.styl`
// rollup input is never emitted as CSS. Compile the single stylesheet
// separately and write dist/app.css after the main bundle finishes.
function stylusBuild(): Plugin {
  return {
    name: 'stylus-build',
    apply: 'build',
    async closeBundle() {
      const root = process.cwd()
      const src = resolve(root, 'src/styles/app.styl')
      const outDir = resolve(root, 'dist')
      const out = resolve(outDir, 'app.css')
      const source = await readFile(src, 'utf8')
      const css = await new Promise<string>((resolveCss, rejectCss) => {
        stylus.render(source, { filename: src }, (err: Error | null, css: string) => {
          if (err) rejectCss(err)
          else resolveCss(css)
        })
      })
      await mkdir(outDir, { recursive: true })
      await writeFile(out, css)
    },
  }
}

export default defineConfig({
  plugins: [
    slmPlugin(),
    devServer({ entry: 'src/index.ts' }),
    build({ entry: 'src/index.ts' }),
    stylusBuild(),
  ],
})
