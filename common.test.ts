import commonmarkTestSuite from 'commonmark-test-suite'
import { it, expect } from 'vitest'

import { barkdown } from './index.js'

const { testCases } = commonmarkTestSuite.latest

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

const tests = testCases.filter(x => activeSections.includes(x.section))

it.each(tests)(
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
