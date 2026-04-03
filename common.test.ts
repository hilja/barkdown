import commonmarkTestSuite from 'commonmark-test-suite'
import { it, expect } from 'vitest'

import { barkdown } from './index.js'

const { testCases } = commonmarkTestSuite.latest

// const indentedCodeBlocks = testCases.filter(
//   x => x.section === 'Indented code blocks'
// )
const lists = testCases.filter(x => x.section === 'Lists' && x.example === 306)

it.each(lists)(
  '$section $example: $markdown',
  ({ markdown, html, section: _section }) => {
    const actual = barkdown(markdown)

    // Debug helpers, JSON.stringify shows new lines and tabs
    console.log(markdown)
    console.log(JSON.stringify(markdown))
    console.log('actual  :', JSON.stringify(actual))
    console.log('expected:', JSON.stringify(html))

    expect(actual).toBe(html)
  }
)
