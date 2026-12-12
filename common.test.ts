import commonmarkTestSuite from 'commonmark-test-suite'
import { test, expect } from 'vitest'

import { barkdown } from './index.js'

// Pin the spec version so dependency upgrades cannot silently change coverage.
const commonMark = commonmarkTestSuite['0.31.2'].testCases

test.for(commonMark)(
  '$section $example: $markdown',
  async ({ markdown, html, section, example }, { annotate }) => {
    const actual = barkdown(markdown)
    // These are printed out by the clean reporter in `scripts/clean.ts`
    await annotate(
      JSON.stringify({
        id: `${section} ${example}`,
        input: markdown,
        expected: html,
        actual: actual,
      })
    )
    expect(actual).toBe(html)
  }
)
