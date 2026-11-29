import slm from 'slm-neo'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import type { Plugin } from 'vite'

const require = createRequire(import.meta.url)
const vmRuntimePath = require.resolve('slm-neo/dist/slm-vm-browser.js')

if (typeof slm?.template?.src !== 'function') {
  throw new Error('slm-neo export shape changed: expected default export with template.src(source, { useAsync })')
}

export async function transformSlm(source: string): Promise<string> {
  const fnSrc = slm.template.src(source, { useAsync: true })
  const vmRuntime = await readFile(vmRuntimePath, 'utf8')
  return [
    vmRuntime,
    'export default async (model) => {',
    '  const vm = new SlmVM.default()',
    `  const fn = (${fnSrc})[0]`,
    '  return await fn.call(model, vm)',
    '}',
    '',
  ].join('\n')
}

export function slmPlugin(): Plugin {
  return {
    name: 'slm-neo-template',
    async load(id) {
      if (!id.endsWith('.slm')) return null
      return transformSlm(await readFile(id, 'utf8'))
    },
  }
}
