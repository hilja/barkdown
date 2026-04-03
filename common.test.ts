import commonmarkTestSuite from 'commonmark-test-suite'
import { it, expect } from 'vitest'

import { barkdown } from './index.js'

const { testCases } = commonmarkTestSuite.latest

const sections = [
  'Tabs',
  'Backslash escapes',
  'Entity and numeric character references',
  'Precedence',
  'Thematic breaks', // Done
  'ATX headings', // Done
  'Setext headings',
  'Indented code blocks',
  'Fenced code blocks',
  'HTML blocks',
  'Link reference definitions',
  'Paragraphs',
  'Blank lines',
  'Block quotes',
  'List items',
  'Lists', // Done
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

const activeSections = [
  'Lists',
  'ATX headings',
  'Thematic breaks',
  // 'Setext headings',
  'Paragraphs',
]

// const indentedCodeBlocks = testCases.filter(
//   x => x.section === 'Indented code blocks'
// )

// const listTests = [
//   301, 302, 303, 304, 305, 307, 308, 309, 310, 311, 312, 313, 314, 315, 316,
//   317, 318, 319, 320, 321, 322, 323,
// ]
const lists = testCases.filter(
  x => activeSections.includes(x.section) /*&& activeTests.includes(x.example)*/
)

it.each(lists)(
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
