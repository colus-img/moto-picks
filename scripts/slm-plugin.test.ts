import { describe, expect, it } from 'vitest'
import { transformSlm } from './slm-plugin.js'

async function loadTemplate(js: string): Promise<(model: Record<string, unknown>) => Promise<string>> {
  return (await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)).default
}

describe('transformSlm', () => {
  it('slm を実行可能な async テンプレート関数を export する JS に変換する', async () => {
    const js = await transformSlm('p Hello ${ name }')
    expect(js).toContain('export default async (model) =>')
    expect(js).not.toMatch(/\bfrom\s+['"]node:/)
    expect(js).not.toMatch(/\bimport\(['"]node:/)
    const tpl = await loadTemplate(js)
    expect(await tpl({ name: 'A' })).toContain('<p>Hello A</p>')
  })
})
