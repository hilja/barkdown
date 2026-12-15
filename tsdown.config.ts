import { defineConfig } from 'tsdown'

export default defineConfig(
  ['index', 'gfm'].map(name => ({
    entry: { [name]: './index.ts' },
    define: { __BARKDOWN_GFM__: String(name === 'gfm') },
    tsconfig: './tsconfig.prod.json',
    outDir: './dist',
    platform: 'browser' as const,
    dts: true,
    minify: true,
    outputOptions: { comments: false },
  }))
)
