import commonmarkTestSuite from 'commonmark-test-suite'
import { test, expect } from 'vitest'

import { barkdown } from './index.js'

// All test sections, comment out to target tests
const activeSections = [
  'Tabs',
  'Backslash escapes',
  'Entity and numeric character references',
  'Precedence',
  'Thematic breaks',
  'ATX headings',
  'Setext headings',
  'Indented code blocks',
  'Fenced code blocks',
  'HTML blocks',
  'Link reference definitions',
  'Paragraphs',
  'Blank lines',
  'Block quotes',
  'List items',
  'Lists',
  'Inlines',
  'Code spans',
  'Emphasis and strong emphasis',
  'Links',
  'Images',
  'Autolinks',
  'Raw HTML',
  'Hard line breaks',
  'Soft line breaks',
  'Textual content',
]

const commonMark = commonmarkTestSuite.latest.testCases.filter(testCase =>
  activeSections.includes(testCase.section)
)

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
