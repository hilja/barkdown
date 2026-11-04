import suite from 'commonmark-test-suite'
import { expect, test } from 'vitest'

import { barkdown } from './index.js'

test('accepts every CommonMark example with CRLF and CR line endings', () => {
  for (const example of suite['0.31.2'].testCases) {
    for (const ending of ['\r\n', '\r']) {
      expect(barkdown(example.markdown.replaceAll('\n', ending))).toBe(
        example.html
      )
    }
  }
})

test('resolves forward and container references in document order', () => {
  expect(
    barkdown(
      '[a] [b] [constructor]\n\n[a]: /first\n\n> [a]: /second\n> heading\n> ---\n\n- [b]: /nested\n\n[constructor]: /safe'
    )
  ).toBe(
    '<p><a href="/first">a</a> <a href="/nested">b</a> <a href="/safe">constructor</a></p>\n<blockquote>\n<h2>heading</h2>\n</blockquote>\n<ul>\n<li></li>\n</ul>\n'
  )
  expect(barkdown('[constructor] &constructor; &toString;')).toBe(
    '<p>[constructor] &amp;constructor; &amp;toString;</p>\n'
  )
  expect(barkdown('[ref]: /url\n---')).toBe('<hr />\n')
})

test('keeps lazy paragraph continuations in their innermost containers', () => {
  expect(barkdown('> - x\n===\n    code\n\n*\nplain')).toBe(
    '<blockquote>\n<ul>\n<li>x\n===\ncode</li>\n</ul>\n</blockquote>\n<ul>\n<li></li>\n</ul>\n<p>plain</p>\n'
  )
  expect(barkdown('  - first\n- second\n\n- third')).toBe(
    '<ul>\n<li>\n<p>first</p>\n</li>\n<li>\n<p>second</p>\n</li>\n<li>\n<p>third</p>\n</li>\n</ul>\n'
  )
})

test('preserves literal tabs and control characters rather than using sentinels', () => {
  expect(barkdown('- a\tb\n  c\td\n\n\u001e\u001f')).toBe(
    '<ul>\n<li>a\tb\nc\td</li>\n</ul>\n<p>\u001e\u001f</p>\n'
  )
  expect(barkdown('>\t\tcode\ttext')).toBe(
    '<blockquote>\n<pre><code>  code\ttext\n</code></pre>\n</blockquote>\n'
  )
  expect(barkdown('a\0b')).toBe('<p>a�b</p>\n')
})

test('distinguishes source spaces from decoded spaces at line breaks', () => {
  expect(barkdown('a&#32;\nb\t\nc  \\n')).toBe('<p>a \nb\t\nc  \\n</p>\n')
  expect(barkdown('a&#32;  \nb\t\\\nc \\\nd')).toBe(
    '<p>a <br />\nb\t<br />\nc <br />\nd</p>\n'
  )
  expect(barkdown('&#9;foo&#32;')).toBe('<p>\tfoo </p>\n')
  expect(barkdown('`x  \ny`')).toBe('<p><code>x   y</code></p>\n')
})

test('keeps later code spans after a failed search of another backtick length', () => {
  expect(barkdown('`` `one` `two`')).toBe(
    '<p>`` <code>one</code> <code>two</code></p>\n'
  )
  expect(barkdown('`` ```one``` ```two```')).toBe(
    '<p>`` <code>one</code> <code>two</code></p>\n'
  )
})

test('matches emphasis using original delimiter lengths after partial consumption', () => {
  expect(barkdown('___a__ b__')).toBe('<p><em><strong>a</strong> b</em>_</p>\n')
  expect(barkdown('***a*b*c***')).toBe(
    '<p><em><em><em>a</em>b</em>c</em>**</p>\n'
  )
  expect(barkdown('*[a*](/x)')).toBe('<p>*<a href="/x">a*</a></p>\n')
})

test('renders images with escaped plain descriptions and encoded URLs', () => {
  expect(barkdown('![*a* `b` &copy; <x a="q">](/café "title")')).toBe(
    '<p><img src="/caf%C3%A9" alt="a b © &lt;x a=&quot;q&quot;&gt;" title="title" /></p>\n'
  )
  expect(barkdown('[x](/a%20b%2F%zz) ![x](/a%20b%2F%zz)')).toBe(
    '<p><a href="/a%20b%2F%25zz">x</a> <img src="/a%20b%2F%25zz" alt="x" /></p>\n'
  )
  expect(barkdown('[x]("a") [y](<>)')).toBe(
    '<p><a href="%22a%22">x</a> <a href="">y</a></p>\n'
  )
})

test('applies targetBlank to all links without leaking options between calls', () => {
  expect(
    barkdown('> - [x](/x) <https://x.io> ![y](/y)', { targetBlank: true })
  ).toBe(
    '<blockquote>\n<ul>\n<li><a href="/x" target="_blank" rel="noreferrer">x</a> <a href="https://x.io" target="_blank" rel="noreferrer">https://x.io</a> <img src="/y" alt="y" /></li>\n</ul>\n</blockquote>\n'
  )
  expect(barkdown('[x](/x)')).toBe('<p><a href="/x">x</a></p>\n')
})

test('supports a named-entity decoder in every Markdown context', () => {
  const decodeEntity = (reference: string) =>
    reference === '&euro;' ? '€' : undefined
  const input =
    '&euro; \\&euro; &unknown;\n\n[x](/&euro; "&euro;") ![&euro;][r]\n\n[r]: /&euro; "&euro;"\n\n```&euro;\n&euro;\n```\n\n`&euro;` <b title="&euro;">'
  expect(barkdown(input, { decodeEntity })).toBe(
    '<p>€ &amp;euro; &amp;unknown;</p>\n<p><a href="/%E2%82%AC" title="€">x</a> <img src="/%E2%82%AC" alt="€" title="€" /></p>\n<pre><code class="language-€">&amp;euro;\n</code></pre>\n<p><code>&amp;euro;</code> <b title="&euro;"></p>\n'
  )
  expect(barkdown('&euro; &copy;')).toBe('<p>&amp;euro; ©</p>\n')
  // Decoder re-entry must not corrupt sticky regex positions in the outer call.
  expect(
    barkdown('&euro; [x](/&euro;) &euro;', {
      decodeEntity: reference => {
        barkdown('[r]: /other\n\n[r]')
        return decodeEntity(reference)
      },
    })
  ).toBe('<p>€ <a href="/%E2%82%AC">x</a> €</p>\n')
})

test('decodes valid numeric references and replaces invalid Unicode scalars', () => {
  expect(
    barkdown(
      '&#0; &#xD800; &#x110000; &#128161; &#x1F4A1; &#12345678; &#x1234567;'
    )
  ).toBe('<p>� � � 💡 💡 &amp;#12345678; &amp;#x1234567;</p>\n')
  expect(barkdown('[x](\ud800)')).toBe('<p><a href="%EF%BF%BD">x</a></p>\n')
})

test('handles deep containers, long unmatched brackets, and long emphasis sequences', () => {
  expect(barkdown('>'.repeat(5000) + ' x')).toBe(
    '<blockquote>\n'.repeat(5000) +
      '<p>x</p>\n' +
      '</blockquote>\n'.repeat(5000)
  )
  expect(barkdown('['.repeat(20000))).toBe('<p>' + '['.repeat(20000) + '</p>\n')
  expect(barkdown('*a* '.repeat(5000))).toBe(
    '<p>' + '<em>a</em> '.repeat(5000).trimEnd() + '</p>\n'
  )
})

test('uses Unicode case folding for references and code points for emphasis', () => {
  expect(
    barkdown(
      '[ẞ] [ﬀ] [ı] [İ]\n\n[ss]: /ss\n[FF]: /ff\n[I]: /i\n[i\u0307]: /dotted'
    )
  ).toBe(
    '<p><a href="/ss">ẞ</a> <a href="/ff">ﬀ</a> [ı] <a href="/dotted">İ</a></p>\n'
  )
  expect(barkdown('a*💡b*')).toBe('<p>a*💡b*</p>\n')
})

test('handles repeated unterminated HTML constructs without losing later valid markup', () => {
  for (const opener of ['<?', '<!--', '<![CDATA[']) {
    const input = 'text ' + (opener + ' ').repeat(10000) + '<b>tail</b>'
    const escaped = opener.replace('<', '&lt;')
    expect(barkdown(input)).toBe(
      '<p>text ' + (escaped + ' ').repeat(10000) + '<b>tail</b></p>\n'
    )
  }
})

test('rejects ASCII controls in bare destinations but accepts them in angle destinations', () => {
  expect(barkdown('[x](/a\u0007b) [x](</a\u0007b>)')).toBe(
    '<p>[x](/a\u0007b) <a href="/a%07b">x</a></p>\n'
  )
})

test('keeps lists tight when blockquote paragraphs continue lazily', () => {
  for (const continuation of ['b', '  b']) {
    expect(barkdown(`- > a\n${continuation}\n- c`)).toBe(
      '<ul>\n<li>\n<blockquote>\n<p>a\nb</p>\n</blockquote>\n</li>\n<li>c</li>\n</ul>\n'
    )
  }
})

test('handles long source space runs and preserves hard and soft breaks', () => {
  const spaces = ' '.repeat(20000)
  expect(barkdown('a' + spaces + 'b')).toBe('<p>a' + spaces + 'b</p>\n')
  expect(barkdown('a' + spaces + '\nb')).toBe('<p>a<br />\nb</p>\n')
  expect(barkdown('a&#32; \nb')).toBe('<p>a \nb</p>\n')
  expect(barkdown('a&#32;  \nb')).toBe('<p>a <br />\nb</p>\n')
})

test('resolves links through many unmatched image openers', () => {
  const count = 10000
  expect(barkdown('!['.repeat(count) + '[x](/x)'.repeat(count))).toBe(
    '<p>' + '!['.repeat(count) + '<a href="/x">x</a>'.repeat(count) + '</p>\n'
  )
  expect(barkdown('[![x](/image)](/link)')).toBe(
    '<p><a href="/link"><img src="/image" alt="x" /></a></p>\n'
  )
  expect(barkdown('[a [b](/inner)](/outer)')).toBe(
    '<p>[a <a href="/inner">b</a>](/outer)</p>\n'
  )
})

test('counts Unicode characters in reference labels rather than UTF-16 units', () => {
  const label = '💡'.repeat(999)
  expect(barkdown(`[x][${label}]\n\n[${label}]: /x`)).toBe(
    '<p><a href="/x">x</a></p>\n'
  )
})

test('uses exact CommonMark HTML block boundaries', () => {
  expect(barkdown('<div/foo>\n*x*')).toBe(
    '<p>&lt;div/foo&gt;\n<em>x</em></p>\n'
  )
  expect(barkdown('<!doctype html>\n*x*')).toBe(
    '<!doctype html>\n<p><em>x</em></p>\n'
  )
  for (const tag of ['pre', 'script', 'style', 'textarea']) {
    expect(barkdown(`<${tag}/>\n*x*`)).toBe(`<p><${tag}/>\n<em>x</em></p>\n`)
  }
  expect(barkdown('<x>\u00a0\n*x*')).toBe('<p><x>\u00a0\n<em>x</em></p>\n')
})

test('preserves Unicode whitespace distinct from Markdown spaces and tabs', () => {
  for (const space of ['\u00a0', '\u2028', '\u2029', '\v', '\f']) {
    expect(barkdown(space + 'x' + space)).toBe(`<p>${space}x${space}</p>\n`)
    expect(barkdown('# ' + space + 'x' + space)).toBe(
      `<h1>${space}x${space}</h1>\n`
    )
    expect(barkdown(`a\n- ${space}`)).toBe(
      `<p>a</p>\n<ul>\n<li>${space}</li>\n</ul>\n`
    )
    expect(barkdown(`x <a b=x${space}y>`)).toBe(`<p>x <a b=x${space}y></p>\n`)
  }
  expect(barkdown('~~~a\u2028b\nx\n~~~')).toBe(
    '<pre><code class="language-a\u2028b">x\n</code></pre>\n'
  )
})

test('does not treat removed reference definitions as blank list lines', () => {
  expect(barkdown('- # a\n  [x]: /u\n  b')).toBe(
    '<ul>\n<li>\n<h1>a</h1>\nb</li>\n</ul>\n'
  )
  expect(barkdown('- # a\n\n  [x]: /u\n  b')).toBe(
    '<ul>\n<li>\n<h1>a</h1>\n<p>b</p>\n</li>\n</ul>\n'
  )
})

test('enforces autolink domain and ASCII control boundaries', () => {
  const domain = 'a'.repeat(63)
  expect(barkdown(`<x@${domain}>`)).toBe(
    `<p><a href="mailto:x@${domain}">x@${domain}</a></p>\n`
  )
  expect(barkdown(`<x@${domain}a>`)).toBe(`<p>&lt;x@${domain}a&gt;</p>\n`)
  expect(barkdown('<http://x\x7fy>')).toBe('<p>&lt;http://x\x7fy&gt;</p>\n')
})

test('renders deeply nested image descriptions once without recursion', () => {
  const count = 20000
  expect(barkdown('![a'.repeat(count) + 'x' + '](/x)'.repeat(count))).toBe(
    '<p><img src="/x" alt="' + 'a'.repeat(count) + 'x" /></p>\n'
  )
  expect(barkdown('![a [b *c*](/link) ![d `e`](/image)](/outer)')).toBe(
    '<p><img src="/outer" alt="a b c d e" /></p>\n'
  )
})

test('handles shared indentation across deeply nested list containers', () => {
  const count = 5000
  expect(barkdown('- '.repeat(count) + 'a\n' + '  '.repeat(count) + 'b')).toBe(
    '<ul>\n<li>\n'.repeat(count - 1) +
      '<ul>\n<li>a\nb</li>\n</ul>\n' +
      '</li>\n</ul>\n'.repeat(count - 1)
  )
})

test('handles long internal whitespace in headings and fence info strings', () => {
  const spaces = ' '.repeat(20000)
  expect(barkdown('# a' + spaces + 'b')).toBe('<h1>a' + spaces + 'b</h1>\n')
  expect(barkdown('```a' + spaces + 'b\nx\n```')).toBe(
    '<pre><code class="language-a">x\n</code></pre>\n'
  )
})

test('enforces the 999-character reference limit including escapes and astral text', () => {
  for (const label of [
    'x'.repeat(1000),
    '💡'.repeat(1000),
    '\\!'.repeat(500),
  ]) {
    const input = `[x][${label}]\n\n[${label}]: /x`
    expect(barkdown(input)).not.toContain('<a ')
  }
  expect(barkdown('- # a\n  [x]:\n  /u\n- b')).toBe(
    '<ul>\n<li>\n<h1>a</h1>\n</li>\n<li>b</li>\n</ul>\n'
  )
})

test('gives inner autolinks precedence over enclosing Markdown links', () => {
  expect(barkdown('[a <https://x> b](/outer)')).toBe(
    '<p>[a <a href="https://x">https://x</a> b](/outer)</p>\n'
  )
  expect(barkdown('[<x@y>][r]\n\n[r]: /outer')).toBe(
    '<p>[<a href="mailto:x@y">x@y</a>]<a href="/outer">r</a></p>\n'
  )
  expect(barkdown('![a <https://x> b](/image)')).toBe(
    '<p><img src="/image" alt="a https://x b" /></p>\n'
  )
  expect(barkdown('[![<https://x>](/image)](/outer)')).toBe(
    '<p>[<img src="/image" alt="https://x" />](/outer)</p>\n'
  )
})

test('handles blank runs in deep containers while preserving code and HTML lines', () => {
  const count = 5000
  const open = '<ul>\n<li>\n'.repeat(count - 1) + '<ul>\n<li>'
  const close = '</li>\n</ul>\n'.repeat(count)
  const prefix = '+ '.repeat(count)
  expect(barkdown(prefix + 'x\n' + '\n'.repeat(count))).toBe(open + 'x' + close)
  for (const blank of ['\n', ' \t \n']) {
    expect(barkdown(prefix + '```\n' + blank.repeat(count))).toBe(
      open + '\n<pre><code>' + '\n'.repeat(count) + '</code></pre>\n' + close
    )
    expect(barkdown(prefix + '<pre>\n' + blank.repeat(count))).toBe(
      open + '\n<pre>\n' + '\n'.repeat(count) + close
    )
    expect(barkdown('```\n' + blank.repeat(3))).toBe(
      '<pre><code>' + blank.repeat(3) + '</code></pre>\n'
    )
  }
  expect(barkdown('- a\n\n\n- b')).toBe(
    '<ul>\n<li>\n<p>a</p>\n</li>\n<li>\n<p>b</p>\n</li>\n</ul>\n'
  )
})
