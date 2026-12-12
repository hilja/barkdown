import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'

import suite from 'commonmark-test-suite'

// Build first. Pass a saved bundle to compare against the same workloads:
// pnpm bench -- /tmp/barkdown-before/min.mjs
const current = new URL('../dist/index.js', import.meta.url)
const modules = [{ name: 'current', url: current }]
const stress = process.argv.includes('--stress')
const baseline = process.argv
  .slice(2)
  .find(arg => arg !== '--' && arg !== '--stress')
if (baseline)
  modules.unshift({ name: 'baseline', url: pathToFileURL(resolve(baseline)) })
const parsers = await Promise.all(
  modules.map(async entry => {
    const code = readFileSync(entry.url)
    console.log(
      `${entry.name}: ${code.length} bytes; gzip ${gzipSync(code).length} bytes`
    )
    return { name: entry.name, parse: (await import(entry.url.href)).barkdown }
  })
)
const prose =
  'A small parser should handle ordinary prose without allocating one object per character. '
/** @type {Array<[string, string[]]>} */
const workloads = [
  [
    'CommonMark suite',
    suite['0.31.2'].testCases.map(example => example.markdown),
  ],
  ['Prose, 44 kB', [prose.repeat(500)]],
  [
    'Multiline, 18 kB',
    ['Some **bold**, *emphasis*, and a [link](/path).\n'.repeat(400)],
  ],
  [
    'Lists, 10 kB',
    ['- item\n  - nested **item**\n  - [link](/x)\n\n'.repeat(250)],
  ],
  ['Fenced code, 44 kB', ['```txt\n' + prose.repeat(500) + '\n```']],
  ['Emphasis, 6 kB', ['*a* **b** '.repeat(600)]],
  ['Unmatched brackets, 4 kB', ['['.repeat(4000)]],
  [
    'References, 5 kB',
    [
      Array.from({ length: 250 }, (_, i) => `[r${i}]: /url\n`).join('') +
        '\n' +
        Array.from({ length: 250 }, (_, i) => `[r${i}]`).join(' '),
    ],
  ],
]
if (stress) {
  /** @type {Array<[string, (n: number) => string]>} */
  const patterns = [
    ['Interior spaces', n => 'a' + ' '.repeat(n) + 'b'],
    ['Heading spaces', n => '# a' + ' '.repeat(n) + 'b'],
    ['Fence info spaces', n => '```a' + ' '.repeat(n) + 'b\nx\n```'],
    ['Images then links', n => '!['.repeat(n) + '[x](/x)'.repeat(n)],
    [
      'Nested image descriptions',
      n => '![a'.repeat(n) + 'x' + '](/x)'.repeat(n),
    ],
    [
      'Nested list indentation',
      n => '- '.repeat(n) + 'a\n' + '  '.repeat(n) + 'b',
    ],
    ['Deep list blank lines', n => '+ '.repeat(n) + 'x\n' + '\n'.repeat(n)],
    ['Unterminated HTML', n => 'text ' + '<!-- '.repeat(n)],
  ]
  workloads.length = 0
  for (const [name, make] of patterns)
    for (const n of [1000, 4000, 16000])
      workloads.push([`${name}, n=${n}`, [make(n)]])
}
console.log(`Node ${process.version}; median ms per workload (lower is better)`)
let checksum = 0
for (const [name, inputs] of workloads) {
  const results = []
  for (const { name: parserName, parse } of parsers) {
    const run = () => {
      for (const input of inputs)
        checksum = (checksum + parse(input).length) % 1000000007
    }
    for (let i = 0; i < 3; i++) run()
    const samples = []
    for (let i = 0; i < 7; i++) {
      const start = performance.now()
      let count = 0
      do {
        run()
        count++
      } while (performance.now() - start < 30)
      samples.push((performance.now() - start) / count)
    }
    samples.sort((a, b) => a - b)
    results.push({ name: parserName, ms: samples[3] })
  }
  const ratio =
    results.length > 1 ? `; ${(results[0].ms / results[1].ms).toFixed(2)}×` : ''
  console.log(
    `${name}: ${results.map(r => `${r.name} ${r.ms.toFixed(3)}`).join('; ')}${ratio}`
  )
}
console.log(`checksum: ${checksum}`)
