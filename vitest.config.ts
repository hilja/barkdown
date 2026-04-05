import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    reporters: [['tree', { summary: false }]],
    includeSource: ['./index.ts'],
  },
})
