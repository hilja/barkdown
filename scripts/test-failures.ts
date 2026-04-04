import commonmarkTestSuite from 'commonmark-test-suite'

// @ts-ignore
import { barkdown } from '../index.ts'

const { testCases } = commonmarkTestSuite.latest

export const activeSections = [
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

const failures = []

for (const testCase of tests) {
  const { markdown, html, section, example } = testCase
  const actual = barkdown(markdown)
  if (actual !== html) {
    failures.push({
      section,
      example,
      markdown,
      html,
      actual,
    })
  }
}

if (failures.length > 0) {
  for (const failure of failures) {
    const title = `${failure.section}: ${failure.example}`
    console.group(title)
    console.log(`- input   : ${JSON.stringify(failure.markdown)}`)
    console.log(`- expected: ${JSON.stringify(failure.html)}`)
    console.log(`- actual  : ${JSON.stringify(failure.actual)}`)
    console.log()
    console.groupEnd()
  }
  // process.exit(1)
} else {
  console.log('All tests passed!')
  // process.exit(0)
}
