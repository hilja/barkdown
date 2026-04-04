import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    reporters: [['dot', { summary: false }]],
    includeSource: ['./index.ts'],
  },
})
