import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

import { barkdown as common } from '@hil/barkdown'
import { barkdown } from '@hil/barkdown/gfm'
import suite from 'commonmark-test-suite'
import gfm from 'gfm-test-suite'
import { expect, test } from 'vitest'

// Exercise the two published entry points, including build-time elimination.
test.each([
  ['index', 6000],
  ['gfm', 8000],
])('%s stays under %i bytes gzip', (name, budget) => {
  const code = readFileSync(new URL(`./dist/${name}.js`, import.meta.url))
  expect(gzipSync(code).length).toBeLessThanOrEqual(budget)
})

test('the default bundle preserves CommonMark 0.31.2', () => {
  for (const { markdown, html } of suite['0.31.2'].testCases)
    expect(common(markdown)).toBe(html)
  expect(common('~draft~\n\n- [x] ship\n\na|b\n-|-')).toBe(
    '<p>~draft~</p>\n<ul>\n<li>[x] ship</li>\n</ul>\n<p>a|b\n-|-</p>\n'
  )
})

// The base sections in 0.29-gfm show HTML before the extensions apply.
// Check both outputs for those examples. The two comment examples follow
// the newer CommonMark grammar in both builds.
const tagFilter = [140, 141, 142, 145, 147]
const extendedLinks = {
  617: '<p>&lt; <a href="http://foo.bar">http://foo.bar</a> &gt;</p>\n',
  620: '<p><a href="http://example.com">http://example.com</a></p>\n',
  621: '<p><a href="mailto:foo@bar.example.com">foo@bar.example.com</a></p>\n',
}
const comments = {
  649: '<p>foo <!-- not a comment -- two hyphens --></p>\n',
  650: '<p>foo <!--> foo --&gt;</p>\n<p>foo <!-- foo---></p>\n',
}

test.for(gfm.testCases)(
  'GFM $section $example',
  ({ example, markdown, html }) => {
    const expected = tagFilter.includes(example)
      ? html.replaceAll(/<(?=\/?(?:style|script))/g, '&lt;')
      : (extendedLinks[example] ?? comments[example] ?? html)
    for (const ending of ['\n', '\r\n', '\r'])
      expect(barkdown(markdown.replaceAll('\n', ending))).toBe(expected)
  }
)

const base = gfm.testCases.filter(
  testCase => !testCase.section.endsWith('(extension)')
)
test('the base examples use the CommonMark grammar without extensions', () => {
  expect(gfm.version).toBe('0.29-gfm')
  expect(gfm.testCases).toHaveLength(677)
  expect(base).toHaveLength(649)
  for (const { example, markdown, html } of base)
    expect(common(markdown)).toBe(comments[example] ?? html)
})

test('tables align cells, pad short rows and discard extra cells', () => {
  expect(barkdown('| A | B | C |\r\n:- | :-: | -:\r\na|b|c|d\r\nx')).toBe(
    '<table>\n<thead>\n<tr>\n<th align="left">A</th>\n<th align="center">B</th>\n<th align="right">C</th>\n</tr>\n</thead>\n' +
      '<tbody>\n<tr>\n<td align="left">a</td>\n<td align="center">b</td>\n<td align="right">c</td>\n</tr>\n' +
      '<tr>\n<td align="left">x</td>\n<td align="center"></td>\n<td align="right"></td>\n</tr>\n</tbody>\n</table>\n'
  )
})

test('table cells resolve escaped pipes, inline markup and forward references', () => {
  expect(
    barkdown('> | x\\|y | [ref] |\n> -|-\n> `\\|` | ~~**gone**~~\n\n[ref]: /r')
  ).toBe(
    '<blockquote>\n<table>\n<thead>\n<tr>\n<th>x|y</th>\n<th><a href="/r">ref</a></th>\n</tr>\n</thead>\n' +
      '<tbody>\n<tr>\n<td><code>|</code></td>\n<td><del><strong>gone</strong></del></td>\n</tr>\n</tbody>\n</table>\n</blockquote>\n'
  )
})

test('tables respect block boundaries and require a matching delimiter row', () => {
  expect(barkdown('intro\n| key |\n| - |\n# next')).toBe(
    '<p>intro</p>\n<table>\n<thead>\n<tr>\n<th>key</th>\n</tr>\n</thead>\n</table>\n<h1>next</h1>\n'
  )
  expect(barkdown('one|two\n|-|\n\nkey\n---\n\n1|2\n--|::')).toBe(
    '<p>one|two\n|-|</p>\n<h2>key</h2>\n<p>1|2\n--|::</p>\n'
  )
})

test('task markers work in nested, ordered and loose lists', () => {
  expect(barkdown('1. [X] **ship**\n   - [ ] test')).toBe(
    '<ol>\n<li><input checked="" disabled="" type="checkbox"> <strong>ship</strong>\n<ul>\n<li><input disabled="" type="checkbox"> test</li>\n</ul>\n</li>\n</ol>\n'
  )
  expect(barkdown('- [x] first\n\n  [ ] second\n- [x]tight')).toBe(
    '<ul>\n<li>\n<p><input checked="" disabled="" type="checkbox"> first</p>\n<p>[ ] second</p>\n</li>\n<li>\n<p>[x]tight</p>\n</li>\n</ul>\n'
  )
})

test('strikethrough pairs equal runs of one or two tildes within a paragraph', () => {
  expect(barkdown('~one~ ~~[two](/t)~~ ~~~three~~~ ~~four~')).toBe(
    '<p><del>one</del> <del><a href="/t">two</a></del> ~~~three~~~ ~~four~</p>\n'
  )
  expect(barkdown('~~left\n\nright~~ `~code~` \\~text~')).toBe(
    '<p>~~left</p>\n<p>right~~ <code>~code~</code> ~text~</p>\n'
  )
})

test('bare web links balance parentheses, trim punctuation and respect domain boundaries', () => {
  expect(barkdown('(www.a.test/x(y)). ~~https://a.test/p~~')).toBe(
    '<p>(<a href="http://www.a.test/x(y)">www.a.test/x(y)</a>). <del><a href="https://a.test/p">https://a.test/p</a></del></p>\n'
  )
  expect(
    barkdown('xwww.a.test http://a_b.test https://a.test/a&copy;<i>')
  ).toBe(
    '<p>xwww.a.test http://a_b.test <a href="https://a.test/a">https://a.test/a</a>©<i></p>\n'
  )
})

test('email addresses, mailto and XMPP use the right scheme and resource', () => {
  expect(barkdown('a+b@c.de. mailto:y@z.io/ xmpp:a@b.co/desk@home/2')).toBe(
    '<p><a href="mailto:a+b@c.de">a+b@c.de</a>. <a href="mailto:y@z.io">mailto:y@z.io</a>/ <a href="xmpp:a@b.co/desk@home">xmpp:a@b.co/desk@home</a>/2</p>\n'
  )
  expect(barkdown('a@b.c- a@b.c_ a@b+c.org')).toBe(
    '<p>a@b.c- a@b.c_ a@b+c.org</p>\n'
  )
})

test('extended links leave explicit labels, image descriptions and code intact', () => {
  expect(
    barkdown('[see www.a.test](/x) ![at https://b.test](/y) `a@b.io`')
  ).toBe(
    '<p><a href="/x">see www.a.test</a> <img src="/y" alt="at https://b.test" /> <code>a@b.io</code></p>\n'
  )
})

test('GFM respects both public options', () => {
  expect(
    barkdown('~~&euro;~~ www.a.test', {
      targetBlank: true,
      decodeEntity: () => '€',
    })
  ).toBe(
    '<p><del>€</del> <a href="http://www.a.test" target="_blank" rel="noreferrer">www.a.test</a></p>\n'
  )
})

test('the tag filter affects block and inline raw HTML only', () => {
  const tags =
    'title textarea style xmp iframe noembed noframes script plaintext'.split(
      ' '
    )
  for (const tag of tags) {
    const pair = `<${tag} id="a"></${tag.toUpperCase()}>`
    expect(barkdown('x ' + pair)).toBe(
      `<p>x ${pair.replaceAll('<', '&lt;')}</p>\n`
    )
  }
  expect(barkdown('<script>run()</script>\n\n<scripted> `<style>`')).toBe(
    '&lt;script>run()&lt;/script>\n<p><scripted> <code>&lt;style&gt;</code></p>\n'
  )
})

test('long invalid email and domain candidates preserve ordinary emphasis', () => {
  for (const text of ['a_'.repeat(16000), 'www._'.repeat(16000)])
    expect(barkdown(text)).toBe(common(text))
})
