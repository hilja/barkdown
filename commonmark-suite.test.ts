import commonmarkTestSuite from 'commonmark-test-suite'
import { test, expect } from 'vitest'

import { barkdown } from './index.js'
import { activeSections } from './scripts/test-failures.js'

const { testCases } = commonmarkTestSuite.latest

const tests = testCases.filter(x => activeSections.includes(x.section))

test.each(tests)(
  '$section $example: $markdown',
  ({ markdown, html, section: _section }) => {
    const actual = barkdown(markdown)

    // Debug helpers, JSON.stringify shows new lines and tabs
    // console.log(markdown)
    // console.log(JSON.stringify(markdown))
    // console.log('actual  :', JSON.stringify(actual))
    // console.log('expected:', JSON.stringify(html))

    expect(actual).toBe(html)
  }
)
