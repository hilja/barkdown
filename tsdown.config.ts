import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: './index.ts',
  tsconfig: './tsconfig.prod.json',
  outDir: './dist',
  platform: 'browser',
  dts: true,
  minify: true,
})
