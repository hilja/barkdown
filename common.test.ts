import commonmarkTestSuite from 'commonmark-test-suite'
import { test, expect } from 'vitest'

import { barkdown } from './index.js'

const activeSections = [
  'Lists',
  'ATX headings',
  'Thematic breaks',
  'Paragraphs',
  'Inlines',
  'Emphasis and strong emphasis',
  'Precedence',
  'Textual content',
  'Soft line breaks',
  'Hard line breaks',
  'Blank lines',
  'Setext headings',
  'Images',
  'Code spans',
  'Link reference definitions',
  'Links',
  'Autolinks',
  'Tabs',

  // Pretty broken:
  // 'List items',
  // 'Raw HTML',
  // 'Indented code blocks',

  // These cause an infinite loop:
  // 'Fenced code blocks',
  // 'Block quotes',
  // 'Backslash escapes',
  // 'HTML blocks',
  // 'Entity and numeric character references',
]

const commonMark = commonmarkTestSuite.latest.testCases.filter(testCase =>
  activeSections.includes(testCase.section)
)

test.for(commonMark)(
  '$section $example: $markdown',
  async ({ markdown, html, section, example }, { annotate }) => {
    const actual = barkdown(markdown)
    // These are printed out by the clean reporter
    await annotate(
      JSON.stringify({
        id: `${section} ${example}`,
        input: markdown,
        expected: html,
        actual: actual,
      })
    )

    // Debug helpers, JSON.stringify shows new lines and tabs
    // console.log(markdown)
    // console.log(JSON.stringify(markdown))
    // console.log('actual  :', JSON.stringify(actual))
    // console.log('expected:', JSON.stringify(html))

    expect(actual).toBe(html)
  }
)
