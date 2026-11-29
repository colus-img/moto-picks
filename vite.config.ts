import { defineConfig } from 'vite'
import build from '@hono/vite-build/cloudflare-workers'
import devServer from '@hono/vite-dev-server'
import { slmPlugin } from './scripts/slm-plugin.js'

export default defineConfig({
  plugins: [
    slmPlugin(),
    devServer({ entry: 'src/index.ts' }),
    build({ entry: 'src/index.ts' }),
  ],
})
