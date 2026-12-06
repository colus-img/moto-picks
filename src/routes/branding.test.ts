import { describe, expect, it } from 'vitest'
import { render } from '../lib/render.js'
import layout from '../../views/layout.slm'

describe('branding', () => {
  it('全画面レイアウトに MotoPicks と非公式フッターを含み旧名を含まない', async () => {
    const html = await render(async () => 'content-body', {}, layout)
    expect(html).toContain('<title>MotoPicks</title>')
    expect(html).toContain('ファンメイドの非公式予想ゲームです。MotoGP公式とは関係ありません。')
    expect(html).not.toContain('MotoPick3')
    expect(html).toContain('content-body')
  })
})
