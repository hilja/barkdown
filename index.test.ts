import { barkdown } from './index.js'

const o = { inline: true }

describe('barkdown', () => {
  /**
   * Paragraph wraps and inline rendering mode
   */
  it('wraps single line to a paragraphs', () => {
    expect(barkdown('Foo bar baz')).toBe('<p>Foo bar baz</p>')
    expect(barkdown('\n\nFoo bar baz\n\n')).toBe('<p>Foo bar baz</p>')
  })
  it('wraps each line line to a paragraph', () => {
    const md = `Foo\n\nBar\n\nBaz`
    expect(barkdown(md)).toBe('<p>Foo</p><p>Bar</p><p>Baz</p>')
    expect(barkdown(`Foo\n\n\n\nBar`)).toBe('<p>Foo</p><p>Bar</p>')
    expect(barkdown(`   Foo\n\nBar`)).toBe('<p>Foo</p><p>Bar</p>')
  })
  it('wrap two \\n separated lines each to paragraph', () => {
    const md = `Foo\nBar\n\nBaz\nBat`
    expect(barkdown(md)).toBe('<p>Foo\nBar</p><p>Baz\nBat</p>')
  })
  it('don’t wrap \\n lines to paragraph', () => {
    expect(barkdown(`Foo\nBar\nBaz`)).toBe('<p>Foo\nBar\nBaz</p>')
  })
  it('skip leading whitespace in \\n lines', () => {
    expect(barkdown(`  Foo\n  Bar\nBaz`)).toBe('<p>Foo\nBar\nBaz</p>')
  })
  it('wrap two \\n separated lines each to paragraph', () => {
    const md = `Foo\nBar\n\nBaz\nBat`
    expect(barkdown(md)).toBe('<p>Foo\nBar</p><p>Baz\nBat</p>')
  })
  it('does not wrap to a paragraph if inline option', () => {
    const md = `Foo\n\nbar\n\nbaz`
    expect(barkdown(md, o)).toBe('Foo<br />bar<br />baz')
    expect(barkdown('Foo bar baz', o)).toBe('Foo bar baz')
  })
  it('hard line break: two spaces or a \\', () => {
    expect(barkdown('Foo\\\nbar')).toBe('<p>Foo<br />bar</p>')
    // Should trim excess spaces
    expect(barkdown('Foo                \nbar')).toBe('<p>Foo<br />bar</p>')
  })

  /**
   * Inline tokens
   */
  it('bold: **', () => {
    expect(barkdown('Foo **bar** baz', o)).toBe('Foo <strong>bar</strong> baz')
  })
  it('bold: __', () => {
    expect(barkdown('Foo __bar__ baz', o)).toBe('Foo <strong>bar</strong> baz')
  })
  it('italics: *', () => {
    expect(barkdown('Foo *bar* baz', o)).toBe('Foo <em>bar</em> baz')
  })
  it('italics: _', () => {
    expect(barkdown('Foo _bar_ baz', o)).toBe('Foo <em>bar</em> baz')
  })
  it('strike through: ~~', () => {
    expect(barkdown('Foo ~~bar~~ baz', o)).toBe('Foo <s>bar</s> baz')
  })
  it('ignores words with special formatting', () => {
    expect(barkdown('Foo bar*baz', o)).toBe('Foo bar*baz')
    expect(barkdown('Foo bar_baz', o)).toBe('Foo bar_baz')
    expect(barkdown('Foo bar**baz', o)).toBe('Foo bar**baz')
    expect(barkdown('Foo bar__baz', o)).toBe('Foo bar__baz')
  })
  it('matching closers for formatting markers', () => {
    expect(barkdown('*foo', o)).toBe('*foo')
    expect(barkdown('_foo', o)).toBe('_foo')
    expect(barkdown('**foo', o)).toBe('**foo')
    expect(barkdown('__foo', o)).toBe('__foo')
    expect(barkdown('foo*', o)).toBe('foo*')
    expect(barkdown('foo_', o)).toBe('foo_')
    expect(barkdown('foo**', o)).toBe('foo**')
    expect(barkdown('foo__', o)).toBe('foo__')
    expect(barkdown('[some **bold text](#winning)', o)).toBe(
      '<a href="#winning">some **bold text</a>'
    )
    expect(barkdown('`foo', o)).toBe('`foo')
  })
  it('treats standalone formatting markers as literal text', () => {
    expect(barkdown('*', o)).toBe('*')
    expect(barkdown('_', o)).toBe('_')
    expect(barkdown('**', o)).toBe('**')
    expect(barkdown('__', o)).toBe('__')
    expect(barkdown('>', o)).toBe('>')
    expect(barkdown('`', o)).toBe('`')
  })

  /**
   * Escapes
   */
  it('do not parse escaped markdown', () => {
    expect(barkdown('Foo \\_bar_ baz', o)).toBe('Foo _bar_ baz')
  })
  it('only first char in ** or __ should be escaped', () => {
    expect(barkdown('Fo \\**bar** baz', o)).toBe('Fo *<em>bar</em>* baz')
    expect(barkdown('Fo \\__bar__ baz', o)).toBe('Fo _<em>bar</em>_ baz')
  })

  /**
   * Headings
   */
  it('setex h1 headings', () => {
    expect(barkdown('Foo\n===', o)).toBe('<h1>Foo</h1>')
    expect(barkdown('Foo\n= =', o)).toBe('Foo= =')
    expect(barkdown('Foo\n=', o)).toBe('<h1>Foo</h1>')
    expect(barkdown('   Foo\n=', o)).toBe('<h1>Foo</h1>')
    expect(barkdown('Foo\n   =', o)).toBe('<h1>Foo</h1>')
    expect(barkdown('Foo\n=     ', o)).toBe('<h1>Foo</h1>')
    expect(barkdown('Foo\n=x', o)).toBe('Foo=x')
  })
  it('setex h2 headings', () => {
    // Not a thematic break
    expect(barkdown('Foo\n---')).toBe('<h2>Foo</h2>')
    expect(barkdown('Foo\n- -', o)).toBe('Foo- -')
    expect(barkdown('Foo\n-', o)).toBe('<h2>Foo</h2>')
    expect(barkdown('   Foo\n-', o)).toBe('<h2>Foo</h2>')
    expect(barkdown('Foo\n   -', o)).toBe('<h2>Foo</h2>')
    expect(barkdown('Foo\n-     ', o)).toBe('<h2>Foo</h2>')
    expect(barkdown('Foo\n-x', o)).toBe('Foo-x')
  })
  it('setex h2 should render an hr if after a list', () => {
    const list = `- One\n---\n- Two`
    expect(barkdown(list)).toBe(
      '<ul><li>One</li></ul><hr /><ul><li>Two</li></ul>'
    )
  })
  it('setex h2 should render an hr if after an atx heading', () => {
    const list = `# Head\n---\n# Head`
    expect(barkdown(list)).toBe('<h1>Head</h1><hr /><h1>Head</h1>')
  })
  it('setex h2 as hr if after blockquote heading', () => {
    const list = `> Block\n---`
    expect(barkdown(list)).toBe('<blockquote>Block</blockquote><hr />')
  })
  it('atx h1 headings', () => {
    expect(barkdown('# Foo bar baz')).toBe('<h1>Foo bar baz</h1>')
  })
  it('atx h2 headings', () => {
    expect(barkdown('## Foo bar baz')).toBe('<h2>Foo bar baz</h2>')
  })
  it('atx h3 headings', () => {
    expect(barkdown('### Foo bar baz')).toBe('<h3>Foo bar baz</h3>')
  })
  it('atx needs a space after #', () => {
    expect(barkdown('#Foo bar baz')).toBe('<p>#Foo bar baz</p>')
  })
  it('atx can be escaped', () => {
    expect(barkdown('\\### Foo bar')).toBe('<p>### Foo bar</p>')
  })
  it('atx ignores trailing and leading spaces', () => {
    expect(barkdown('##    Foo bar      ')).toBe('<h2>Foo bar</h2>')
  })
  it('atx can be indented 3 spaces', () => {
    expect(barkdown(' ### Foo\n  ## Bar\n   # Baz')).toBe(
      '<h3>Foo</h3><h2>Bar</h2><h1>Baz</h1>'
    )
  })
  it('atx closing sequence', () => {
    expect(barkdown('## Foo ##')).toBe('<h2>Foo</h2>')
    expect(barkdown('## Foo \\##')).toBe('<h2>Foo ##</h2>')
    expect(barkdown('## Foo##')).toBe('<h2>Foo##</h2>')
    expect(barkdown('## Foo    ##   ###  ###')).toBe('<h2>Foo</h2>')
    expect(barkdown('## Foo ## a')).toBe('<h2>Foo ## a</h2>')
  })
  it('atx inline styles', () => {
    expect(barkdown('## Foo _bar_ **baz**')).toBe(
      '<h2>Foo <em>bar</em> <strong>baz</strong></h2>'
    )
    expect(barkdown('## Foo `bar`')).toBe('<h2>Foo <code>bar</code></h2>')
  })
  it('numbered heading text renders headings (not ordered lists)', () => {
    expect(barkdown('# 1. I')).toBe('<h1>1. I</h1>')
    expect(barkdown('## 2. Like')).toBe('<h2>2. Like</h2>')
    expect(barkdown('### 2.1 Tiny')).toBe('<h3>2.1 Tiny</h3>')
    expect(barkdown('#### 2.2 baz')).toBe('<h4>2.2 baz</h4>')
  })
  it.todo('atx headings can be empty', () => {
    expect(barkdown('##')).toBe('<h2></h2>')
    expect(barkdown('## ##')).toBe('<h2></h2>')
  })

  /**
   * Links
   */
  it('links', () => {
    expect(
      barkdown('[Snarkdown](https://github.com/developit/snarkdown)', o)
    ).toBe('<a href="https://github.com/developit/snarkdown">Snarkdown</a>')
  })

  it('anchor links', () => {
    expect(barkdown('[Example](#example)', o)).toBe(
      '<a href="#example">Example</a>'
    )
  })
  it('reference links', () => {
    expect(barkdown('\nhello [World]!\n[world]: https://example.com', o)).toBe(
      'hello <a href="https://example.com">World</a>!'
    )
  })
  it('orphaned reference links as text', () => {
    expect(
      barkdown('\nhello [World]!\n[world_x]: https://example.com', o)
    ).toBe('hello [World]!')
  })
  it('reference links in non inline mode', () => {
    expect(barkdown('\nhello [World]!\n[world]: https://example.com')).toBe(
      '<p>hello <a href="https://example.com">World</a>!</p>'
    )
  })
  it('reference links without excessive linebreaks', () => {
    expect(
      barkdown('\nhello [World]!\n\n[world]: https://example.com', o)
    ).toBe('hello <a href="https://example.com">World</a>!')
  })

  /**
   * Images
   */
  it('images', () => {
    expect(barkdown('![foo](foo.png)', o)).toBe(
      '<img src="foo.png" alt="foo" />'
    )
    expect(barkdown('![](foo.png)', o)).toBe('<img src="foo.png" alt="" />')
  })
  it('images within links', () => {
    expect(barkdown('[![](toc.png)](#toc)', o)).toBe(
      '<a href="#toc"><img src="toc.png" alt="" /></a>'
    )
    expect(barkdown('[![a](a.png)](#a) [![b](b.png)](#b)', o)).toBe(
      '<a href="#a"><img src="a.png" alt="a" /></a> <a href="#b"><img src="b.png" alt="b" /></a>'
    )
  })

  /**
   * Lists
   */
  it('unordered lists *', () => {
    expect(barkdown('* One\n* Two')).toBe('<ul><li>One</li><li>Two</li></ul>')
  })
  it('unordered lists -', () => {
    expect(barkdown('- One\n- Two')).toBe('<ul><li>One</li><li>Two</li></ul>')
  })
  it('unordered list +', () => {
    expect(barkdown('+ One\n+ Two')).toBe('<ul><li>One</li><li>Two</li></ul>')
  })
  it('unordered lists with mixed bullet', () => {
    expect(barkdown('+ One\n* Two\n- Three')).toBe(
      '<ul><li>One</li><li>Two</li><li>Three</li></ul>'
    )
  })
  it('nested unordered lists', () => {
    const list = `
- One
  - Two
`
    expect(barkdown(list)).toBe('<ul><li>One<ul><li>Two</li></ul></li></ul>')
  })
  it('ordered lists', () => {
    expect(barkdown('1. Ordered\n2. Lists\n4. Numbers are ignored')).toBe(
      '<ol><li>Ordered</li><li>Lists</li><li>Numbers are ignored</li></ol>'
    )
  })

  /**
   * Code
   */
  it('inline code', () => {
    expect(barkdown('Code `var a = 1`', o)).toBe('Code <code>var a = 1</code>')
  })
  it('escapes inline code', () => {
    expect(barkdown('a `<">` b', o)).toBe('a <code>&lt;&quot;&gt;</code> b')
  })
  it('code block with backticks', () => {
    expect(barkdown('```\nfunction code() {\n\treturn "Foo";\n}\n```')).toBe(
      '<pre class="code"><code>function code() {\n\treturn &quot;Foo&quot;;\n}</code></pre>'
    )
    expect(barkdown('```js\nfunction code() {\n\treturn "Foo";\n}\n```')).toBe(
      '<pre class="code js"><code class="language-js">function code() {\n\treturn &quot;Foo&quot;;\n}</code></pre>'
    )
  })
  it('code block with tildes', () => {
    expect(barkdown('~~~\nfunction code() {\n\treturn "Foo";\n}\n~~~')).toBe(
      '<pre class="code"><code>function code() {\n\treturn &quot;Foo&quot;;\n}</code></pre>'
    )
    expect(barkdown('~~~js\nfunction code() {\n\treturn "Foo";\n}\n~~~')).toBe(
      '<pre class="code js"><code class="language-js">function code() {\n\treturn &quot;Foo&quot;;\n}</code></pre>'
    )
  })
  it('indented code blocks', () => {
    expect(barkdown("    var foo = 'bar'\n    var bar = 'foo'")).toBe(
      `<pre class="code"><code>var foo = 'bar'\nvar bar = 'foo'</code></pre>`
    )
  })
  it('escapes code blocks', () => {
    expect(barkdown('```\n<foo>\n```')).toBe(
      '<pre class="code"><code>&lt;foo&gt;</code></pre>'
    )
  })

  /**
   * Blockquotes
   */
  it('blockquotes', () => {
    expect(barkdown('> Foo bar baz')).toBe(
      '<blockquote>Foo bar baz</blockquote>'
    )
  })
  it('blockquotes, multiline', () => {
    expect(barkdown('> Foo\n> bar\n> baz')).toBe(
      '<blockquote>Foo\nbar\nbaz</blockquote>'
    )
  })
  it('inline formatting in blockquotes', () => {
    expect(barkdown('> Foo __bar__ baz')).toBe(
      '<blockquote>Foo <strong>bar</strong> baz</blockquote>'
    )
  })
  it('headings within blockquote', () => {
    const md = `
> # foo
> ## bar
> ### baz`
    expect(barkdown(md)).toBe(
      '<blockquote><h1>foo</h1><h2>bar</h2><h3>baz</h3></blockquote>'
    )
  })
  it('lists within blockquote', () => {
    const md = `
> - one
> - two
> - **three**
hello
`
    expect(barkdown(md, o)).toBe(
      '<blockquote><ul><li>one</li><li>two</li><li><strong>three</strong></li></ul></blockquote>hello'
    )
  })
  it('lists within blockquotes in non-inline mode', () => {
    const md = `
> - one
> - two
> - **three**
hello
`
    expect(barkdown(md)).toBe(
      '<blockquote><ul><li>one</li><li>two</li><li><strong>three</strong></li></ul></blockquote><p>hello</p>'
    )
  })
  it('setex heading in blockquote', () => {
    const md = `
> Foo
> ===
> Bar`
    expect(barkdown(md)).toBe('<blockquote><h1>Foo</h1>Bar</blockquote>')
  })
  it('setex h2 in blockquote should not render an hr', () => {
    const md = `
> Foo
> ---
> Bar`
    expect(barkdown(md)).toBe('<blockquote><h2>Foo</h2>Bar</blockquote>')
  })
  it('code block in blockquote', () => {
    const md = '> ```\n> const foo = "bar"\n> ```'
    expect(barkdown(md)).toBe(
      '<blockquote><pre class="code"><code>const foo = &quot;bar&quot;</code></pre></blockquote>'
    )
  })
  it('thematic break in blockquote', () => {
    expect(barkdown('> ---')).toBe('<blockquote><hr /></blockquote>')
    expect(barkdown('> * * *')).toBe('<blockquote><hr /></blockquote>')
  })
  it('mixed block rules in blockquote', () => {
    const md =
      '> Foo\n> ===\n> - one\n> - two\n> ```\n> const foo = "bar"\n> ```'
    expect(barkdown(md)).toBe(
      '<blockquote><h1>Foo</h1><ul><li>one</li><li>two</li></ul><pre class="code"><code>const foo = &quot;bar&quot;</code></pre></blockquote>'
    )
  })
  it('thematic break followed by setex heading in blockquote', () => {
    const md = '> ---\n> Foo\n> ---'
    expect(barkdown(md)).toBe('<blockquote><hr /><h2>Foo</h2></blockquote>')
  })

  /**
   * Thematic breaks
   */
  it('thematic break: ---', () => {
    expect(barkdown('foo\n\n---\nbar', o)).toBe('foo<hr />bar')
    expect(barkdown('foo\n---\nbar', o)).toBe('<h2>foo</h2>bar') // Should be a heading
    expect(barkdown('foo\n\n---  \nbar', o)).toBe('foo<hr />bar')
    expect(barkdown('foo\n\n   ---\nbar', o)).toBe('foo<hr />bar')
    expect(barkdown('foo\n\n- - -\nbar', o)).toBe('foo<hr />bar')
    expect(barkdown('foo\n\n   - - -\nbar', o)).toBe('foo<hr />bar')
    expect(barkdown('foo\n\n----\nbar', o)).toBe('foo<hr />bar')
    expect(barkdown('> foo\n\n---\nbar', o)).toBe(
      '<blockquote>foo</blockquote><hr />bar'
    )
  })
  it('thematic break: * * *', () => {
    expect(barkdown('foo\n***\nbar', o)).toBe('foo<hr />bar')
    expect(barkdown('foo\n* * *\nbar', o)).toBe('foo<hr />bar')
    expect(barkdown('foo\n  * * *\nbar', o)).toBe('foo<hr />bar')
    expect(barkdown('foo\n   * * *   \nbar', o)).toBe('foo<hr />bar')
    expect(barkdown('foo\n* * * *\nbar', o)).toBe('foo<hr />bar')
    expect(barkdown('> foo\n\n* * *\nbar', o)).toBe(
      '<blockquote>foo</blockquote><hr />bar'
    )
  })

  /**
   * Repeated structures
   */
  it('parses the same markdown repeatedly without leaking regex state', () => {
    const input = '> - one\n> - **two**\n\nFoo bar baz\n---'
    const expected =
      '<blockquote><ul><li>one</li><li><strong>two</strong></li></ul></blockquote><h2>Foo bar baz</h2>'
    expect(barkdown(input)).toBe(expected)
    expect(barkdown(input)).toBe(expected)
    expect(barkdown(input)).toBe(expected)
  })
  it('parses nested markdown structures repeatedly', () => {
    const input =
      '# Foo [bar baz]\n\n[bar baz]: https://github.com/developit/snarkdown'
    const expected =
      '<h1>Foo <a href="https://github.com/developit/snarkdown">bar baz</a></h1>'
    expect(Array.from({ length: 5 }, () => barkdown(input, o))).toEqual([
      expected,
      expected,
      expected,
      expected,
      expected,
    ])
  })
})
