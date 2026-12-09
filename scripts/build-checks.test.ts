import { describe, expect, it } from 'vitest'
import { checkBuild, type BuildFs } from './build-checks.js'

const okFs = (): BuildFs => ({
  readFile: (path) => path === 'dist/index.js'
    ? 'export { scheduled }'
    : '[assets]\ndirectory = "./dist"',
  exists: (path) => path === 'dist/app.css',
})

describe('checkBuild', () => {
  it('すべて揃っていればエラーなし', () => {
    expect(checkBuild(okFs())).toEqual([])
  })

  it('scheduled がバンドルに無ければエラー', () => {
    const fs = okFs()
    fs.readFile = (path) => path === 'dist/index.js' ? 'export default app' : '[assets]'
    expect(checkBuild(fs)).toContain('scheduled export missing from dist/index.js')
  })

  it('git+ssh が残っていればエラー', () => {
    const fs = okFs()
    fs.readFile = (path) => path === 'dist/index.js'
      ? 'scheduled git+ssh://git@github.com/'
      : '[assets]'
    expect(checkBuild(fs)).toContain('git+ssh found in dist/index.js')
  })

  it('app.css が無ければエラー', () => {
    const fs = okFs()
    fs.exists = () => false
    expect(checkBuild(fs)).toContain('dist/app.css missing')
  })

  it('wrangler.toml に [assets] が無ければエラー', () => {
    const fs = okFs()
    fs.readFile = (path) => path === 'dist/index.js' ? 'scheduled' : '[triggers]'
    expect(checkBuild(fs)).toContain('[assets] missing from wrangler.toml')
  })
})
