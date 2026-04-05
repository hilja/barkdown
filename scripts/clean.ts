import type { Reporter, TestModule } from 'vitest/node'

const annotations = { id: '', input: '', expected: '', actual: '' }

type Annotation = typeof annotations

function parseAnnotations(input: string): Annotation {
  try {
    const parsed = JSON.parse(input) as Annotation
    const actual = Object.keys(parsed)
    const expected = Object.keys(annotations)
    if (!expected.every(key => actual.includes(key))) {
      throw new TypeError(
        `Received: "${actual.join(', ')}". Expected: "${expected.join(', ')}".`
      )
    }
    return parsed
  } catch (err) {
    throw new Error('Annotations parsing error', { cause: err })
  }
}

/**
 * Prints failed tests with JSON.stringify showing the full string with visible
 * line endings and tabs:
 *
 * Raw HTML 619
 * input   : "<a h*#ref=\"hi\">\n"
 * expected: "<p>&lt;a h*#ref=&quot;hi&quot;&gt;</p>\n"
 * actual  : "<p><a h*#ref=\"hi\"></p>\n"
 */
export default class CleanReporter implements Reporter {
  onTestRunEnd(testModules: ReadonlyArray<TestModule>) {
    for (const module of testModules) {
      if (module.state() === 'passed') {
        console.log('All tests passed!')
        return
      }

      const tests = [...module.children.tests()]
      const failureCount = tests.filter(test => !test.ok()).length
      console.log(`${failureCount} failed tests:\n`)

      for (const test of tests) {
        if (test.ok()) continue
        for (const { message } of test.annotations()) {
          for (const [key, val] of Object.entries(parseAnnotations(message))) {
            if (key === 'id') console.log(val)
            else console.log(`${key.padEnd(8, ' ')}:`, JSON.stringify(val))
          }
        }
        console.log()
      }
    }
  }
}
