import { barkdown } from './index.js'

describe('barkdown', () => {
  const opts = { inline: true }
  it('should wrap to a paragraph', () => {
    expect(barkdown('I like tiny libraries')).toEqual(
      '<p>I like tiny libraries</p>'
    )
  })
  it('should not wrap to a paragraph if inline option is true', () => {
    expect(barkdown('I like tiny libraries', opts)).toEqual(
      'I like tiny libraries'
    )
  })

  it('parses bold with **', () => {
    expect(barkdown('I **like** tiny libraries', opts)).toEqual(
      'I <strong>like</strong> tiny libraries'
    )
  })

  it('parses bold with __', () => {
    expect(barkdown('I __like__ tiny libraries', opts)).toEqual(
      'I <strong>like</strong> tiny libraries'
    )
  })

  it('parses italics with *', () => {
    expect(barkdown('I *like* tiny libraries', opts)).toEqual(
      'I <em>like</em> tiny libraries'
    )
  })

  it('parses italics with _', () => {
    expect(barkdown('I _like_ tiny libraries', opts)).toEqual(
      'I <em>like</em> tiny libraries'
    )
  })

  // oxlint-disable-next-line vitest/warn-todo
  it.todo('parses strinke through with ~~', () => {
    expect(barkdown('I ~~hate~~ tiny libraries')).toEqual(
      'I <s>hate</s> tiny libraries'
    )
  })

  // oxlint-disable-next-line vitest/warn-todo
  it.todo('do not parse escaped markdown', () => {
    expect(barkdown('I \\_like_ tiny libraries')).toEqual(
      'I \\_like_ tiny libraries'
    )
    expect(barkdown('I \\**like** tiny libraries')).toEqual(
      'I \\**like** tiny libraries'
    )
  })

  it('ignores words with special formatting', () => {
    expect(barkdown('I like tiny*libraries', opts)).toEqual(
      'I like tiny*libraries'
    )
    expect(barkdown('I like tiny_libraries', opts)).toEqual(
      'I like tiny_libraries'
    )
    expect(barkdown('I like tiny**libraries', opts)).toEqual(
      'I like tiny**libraries'
    )
    expect(barkdown('I like tiny__libraries', opts)).toEqual(
      'I like tiny__libraries'
    )
  })

  it('parses H1 titles', () => {
    expect(barkdown('# I like tiny libraries')).toEqual(
      '<h1>I like tiny libraries</h1>'
    )
  })

  it('parses underlined (setex) H1 titles', () => {
    expect(barkdown('I like tiny libraries\n===')).toEqual(
      '<h1>I like tiny libraries</h1>'
    )
  })

  it('parses underlined (setex) H2 titles', () => {
    expect(barkdown('I like tiny libraries\n---')).toEqual(
      '<h2>I like tiny libraries</h2>'
    )
  })

  it('parses H2 titles', () => {
    expect(barkdown('## I like tiny libraries')).toEqual(
      '<h2>I like tiny libraries</h2>'
    )
  })

  it('parses H3 titles', () => {
    expect(barkdown('### I like tiny libraries')).toEqual(
      '<h3>I like tiny libraries</h3>'
    )
  })

  it('parses titles and keeps h tags if inline option is true', () => {
    expect(barkdown('## I like tiny libraries', opts)).toEqual(
      '<h2>I like tiny libraries</h2>'
    )
  })

  it('parses numbered heading text', () => {
    expect(barkdown('# 1. I')).toEqual('<h1>1. I</h1>')
    expect(barkdown('## 2. Like')).toEqual('<h2>2. Like</h2>')
    expect(barkdown('### 2.1 Tiny')).toEqual('<h3>2.1 Tiny</h3>')
    expect(barkdown('#### 2.2 Libraries')).toEqual('<h4>2.2 Libraries</h4>')
  })

  it('parses links', () => {
    expect(
      barkdown('[Snarkdown](https://github.com/developit/snarkdown)', opts)
    ).toEqual('<a href="https://github.com/developit/snarkdown">Snarkdown</a>')
  })

  it('parses anchor links', () => {
    expect(barkdown('[Example](#example)', opts)).toEqual(
      '<a href="#example">Example</a>'
    )
  })

  it('parses images', () => {
    expect(barkdown('![foo](foo.png)', opts)).toEqual(
      '<img src="foo.png" alt="foo" />'
    )
    expect(barkdown('![](foo.png)', opts)).toEqual(
      '<img src="foo.png" alt="" />'
    )
  })

  it('parses images within links', () => {
    expect(barkdown('[![](toc.png)](#toc)', opts)).toEqual(
      '<a href="#toc"><img src="toc.png" alt="" /></a>'
    )
    expect(barkdown('[![a](a.png)](#a) [![b](b.png)](#b)', opts)).toEqual(
      '<a href="#a"><img src="a.png" alt="a" /></a> <a href="#b"><img src="b.png" alt="b" /></a>'
    )
  })

  it('parses reference links', () => {
    expect(
      barkdown('\nhello [World]!\n[world]: https://example.com', opts)
    ).toEqual('hello <a href="https://example.com">World</a>!')
  })

  it('parses reference links in non inline mode', () => {
    expect(barkdown('\nhello [World]!\n[world]: https://example.com')).toEqual(
      '<p>hello <a href="https://example.com">World</a>!</p>'
    )
  })

  it('parses reference links without creating excessive linebreaks', () => {
    expect(
      barkdown('\nhello [World]!\n\n[world]: https://example.com', opts)
    ).toEqual('hello <a href="https://example.com">World</a>!')
  })

  it('parses an unordered list with *', () => {
    expect(barkdown('* One\n* Two')).toEqual(
      '<ul><li>One</li><li>Two</li></ul>'
    )
  })

  it('parses an unordered list with -', () => {
    expect(barkdown('- One\n- Two')).toEqual(
      '<ul><li>One</li><li>Two</li></ul>'
    )
  })

  it('parses an unordered list with +', () => {
    expect(barkdown('+ One\n+ Two')).toEqual(
      '<ul><li>One</li><li>Two</li></ul>'
    )
  })

  it('parses an unordered list with mixed bullet point styles', () => {
    expect(barkdown('+ One\n* Two\n- Three')).toEqual(
      '<ul><li>One</li><li>Two</li><li>Three</li></ul>'
    )
  })

  it('parses nested unordered lists with', () => {
    const list = `
- One
  - Two
`
    expect(barkdown(list)).toEqual('<ul><li>One<ul><li>Two</li></ul></li></ul>')
  })

  it('parses an ordered list', () => {
    expect(barkdown('1. Ordered\n2. Lists\n4. Numbers are ignored')).toEqual(
      '<ol><li>Ordered</li><li>Lists</li><li>Numbers are ignored</li></ol>'
    )
  })

  it('parses two new lines as line breaks', () => {
    expect(barkdown('Something with\n\na line break', opts)).toEqual(
      'Something with<br />a line break'
    )
  })

  it('parses two spaces as a line break', () => {
    expect(barkdown('Something with  \na line break', opts)).toEqual(
      'Something with<br />a line break'
    )
  })

  it('parses inline code', () => {
    expect(barkdown('Here is some code `var a = 1`.', opts)).toEqual(
      'Here is some code <code>var a = 1</code>.'
    )
  })

  it('escapes inline code', () => {
    expect(barkdown('a `<">` b', opts)).toEqual(
      'a <code>&lt;&quot;&gt;</code> b'
    )
  })

  it('parses three backtricks (```) as a code block', () => {
    expect(
      barkdown(
        '```\nfunction codeBlocks() {\n\treturn "Can be inserted";\n}\n```'
      )
    ).toEqual(
      '<pre class="code"><code>function codeBlocks() {\n\treturn &quot;Can be inserted&quot;;\n}</code></pre>'
    )

    expect(
      barkdown(
        '```js\nfunction codeBlocks() {\n\treturn "Can be inserted";\n}\n```'
      )
    ).toEqual(
      '<pre class="code js"><code class="language-js">function codeBlocks() {\n\treturn &quot;Can be inserted&quot;;\n}</code></pre>'
    )
  })

  // oxlint-disable-next-line vitest/warn-todo
  it.todo('parses tabs as a code poetry block', () => {
    expect(barkdown('\tvar a = 1')).toEqual(
      '<pre class="code poetry"><code>var a = 1</code></pre>'
    )
  })

  it('escapes code blocks', () => {
    expect(barkdown('```\n<foo>\n```')).toEqual(
      '<pre class="code"><code>&lt;foo&gt;</code></pre>'
    )
  })

  it('parses a block quote', () => {
    expect(barkdown('> To be or not to be')).toEqual(
      '<blockquote>To be or not to be</blockquote>'
    )
  })

  // oxlint-disable-next-line vitest/warn-todo
  it.todo('parses lists within block quotes', () => {
    expect(barkdown('> - one\n> - two\n> - **three**\nhello')).toEqual(
      '<blockquote><ul><li>one</li><li>two</li><li><strong>three</strong></li></ul></blockquote>\nhello'
    )
  })
})
