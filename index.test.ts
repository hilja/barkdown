import { barkdown } from './index.js'

const o = { inline: true }

describe('barkdown', () => {
  /**
   * Inline rendering mode
   */
  it('wraps to a paragraph', () => {
    expect(barkdown('Foo bar baz')).toEqual('<p>Foo bar baz</p>')
  })
  it('does not wrap to a paragraph if inline option', () => {
    expect(barkdown('Foo bar baz', o)).toEqual('Foo bar baz')
  })

  /**
   * Inline tokens
   */
  it('bold with **', () => {
    expect(barkdown('Foo **bar** baz', o)).toEqual(
      'Foo <strong>bar</strong> baz'
    )
  })
  it('bold with __', () => {
    expect(barkdown('Foo __bar__ baz', o)).toEqual(
      'Foo <strong>bar</strong> baz'
    )
  })
  it('italics with *', () => {
    expect(barkdown('Foo *bar* baz', o)).toEqual('Foo <em>bar</em> baz')
  })
  it('italics with _', () => {
    expect(barkdown('Foo _bar_ baz', o)).toEqual('Foo <em>bar</em> baz')
  })
  it('strinke through with ~~', () => {
    expect(barkdown('Foo ~~bar~~ baz', o)).toEqual('Foo <s>bar</s> baz')
  })
  it('ignores words with special formatting', () => {
    expect(barkdown('Foo bar*baz', o)).toEqual('Foo bar*baz')
    expect(barkdown('Foo bar_baz', o)).toEqual('Foo bar_baz')
    expect(barkdown('Foo bar**baz', o)).toEqual('Foo bar**baz')
    expect(barkdown('Foo bar__baz', o)).toEqual('Foo bar__baz')
  })
  it('matching closers for formatting markers', () => {
    expect(barkdown('*foo', o)).toEqual('*foo')
    expect(barkdown('_foo', o)).toEqual('_foo')
    expect(barkdown('**foo', o)).toEqual('**foo')
    expect(barkdown('__foo', o)).toEqual('__foo')
    expect(barkdown('foo*', o)).toEqual('foo*')
    expect(barkdown('foo_', o)).toEqual('foo_')
    expect(barkdown('foo**', o)).toEqual('foo**')
    expect(barkdown('foo__', o)).toEqual('foo__')
    expect(barkdown('[some **bold text](#winning)', o)).toEqual(
      '<a href="#winning">some **bold text</a>'
    )
    expect(barkdown('`foo', o)).toEqual('`foo')
  })
  it('treats standalone formatting markers as literal text', () => {
    expect(barkdown('*', o)).toEqual('*')
    expect(barkdown('_', o)).toEqual('_')
    expect(barkdown('**', o)).toEqual('**')
    expect(barkdown('__', o)).toEqual('__')
    expect(barkdown('>', o)).toEqual('>')
    expect(barkdown('`', o)).toEqual('`')
  })

  /**
   * Escapes
   */
  it('do not parse escaped markdown', () => {
    expect(barkdown('Foo \\_bar_ baz', o)).toEqual('Foo _bar_ baz')
  })
  it('only first chacter in ** or __ should be escaped', () => {
    expect(barkdown('Fo \\**bar** baz', o)).toEqual('Fo *<em>bar</em>* baz')
    expect(barkdown('Fo \\__bar__ baz', o)).toEqual('Fo _<em>bar</em>_ baz')
  })

  /**
   * Headings
   */
  it('setex h1 headings', () => {
    expect(barkdown('Foo\n===', o)).toEqual('<h1>Foo</h1>')
    expect(barkdown('Foo\n= =', o)).toEqual('Foo= =')
    expect(barkdown('Foo\n=', o)).toEqual('<h1>Foo</h1>')
    expect(barkdown('   Foo\n=', o)).toEqual('<h1>Foo</h1>')
    expect(barkdown('Foo\n   =', o)).toEqual('<h1>Foo</h1>')
    expect(barkdown('Foo\n=     ', o)).toEqual('<h1>Foo</h1>')
    expect(barkdown('Foo\n=x', o)).toEqual('Foo=x')
  })

  it('setex h2 headings', () => {
    expect(barkdown('Foo\n---')).toEqual('<h2>Foo</h2>')
    expect(barkdown('Foo\n- -', o)).toEqual('Foo- -')
    expect(barkdown('Foo\n-', o)).toEqual('<h2>Foo</h2>')
    expect(barkdown('   Foo\n-', o)).toEqual('<h2>Foo</h2>')
    expect(barkdown('Foo\n   -', o)).toEqual('<h2>Foo</h2>')
    expect(barkdown('Foo\n-     ', o)).toEqual('<h2>Foo</h2>')
    expect(barkdown('Foo\n-x', o)).toEqual('Foo-x')
  })

  it('setex h2 should render an hr if after a list', () => {
    const list = `
- One
---
- Two`
    expect(barkdown(list)).toEqual(
      '<ul><li>One</li></ul><hr /><ul><li>Two</li></ul>'
    )
  })

  it('setex h2 should render an hr if after an atx heading', () => {
    const list = `
# Head
---
# Head`
    expect(barkdown(list)).toEqual('<h1>Head</h1><hr /><h1>Head</h1>')
  })

  it('setex h2 as hr if after blockquote heading', () => {
    const list = `
> Block
---`
    expect(barkdown(list)).toEqual('<blockquote>Block</blockquote><hr />')
  })

  it('atx h1 headings', () => {
    expect(barkdown('# Foo bar baz')).toEqual('<h1>Foo bar baz</h1>')
  })
  it('atx h2 headings', () => {
    expect(barkdown('## Foo bar baz')).toEqual('<h2>Foo bar baz</h2>')
  })

  it('atx h2 headings', () => {
    expect(barkdown('### Foo bar baz')).toEqual('<h3>Foo bar baz</h3>')
  })

  it('parses atx and keeps h tags if inline option is true', () => {
    expect(barkdown('## Foo bar baz', o)).toEqual('<h2>Foo bar baz</h2>')
  })

  it('numbered heading text as headings (not as ordered lists)', () => {
    expect(barkdown('# 1. I')).toEqual('<h1>1. I</h1>')
    expect(barkdown('## 2. Like')).toEqual('<h2>2. Like</h2>')
    expect(barkdown('### 2.1 Tiny')).toEqual('<h3>2.1 Tiny</h3>')
    expect(barkdown('#### 2.2 baz')).toEqual('<h4>2.2 baz</h4>')
  })

  /**
   * Links
   */
  it('links', () => {
    expect(
      barkdown('[Snarkdown](https://github.com/developit/snarkdown)', o)
    ).toEqual('<a href="https://github.com/developit/snarkdown">Snarkdown</a>')
  })

  it('anchor links', () => {
    expect(barkdown('[Example](#example)', o)).toEqual(
      '<a href="#example">Example</a>'
    )
  })
  it('reference links', () => {
    expect(
      barkdown('\nhello [World]!\n[world]: https://example.com', o)
    ).toEqual('hello <a href="https://example.com">World</a>!')
  })
  it('orphaned reference links as text', () => {
    expect(
      barkdown('\nhello [World]!\n[worldx]: https://example.com', o)
    ).toEqual('hello [World]!')
  })
  it('reference links in non inline mode', () => {
    expect(barkdown('\nhello [World]!\n[world]: https://example.com')).toEqual(
      '<p>hello <a href="https://example.com">World</a>!</p>'
    )
  })
  it('reference links without excessive lineb reaks', () => {
    expect(
      barkdown('\nhello [World]!\n\n[world]: https://example.com', o)
    ).toEqual('hello <a href="https://example.com">World</a>!')
  })

  /**
   * Images
   */
  it('images', () => {
    expect(barkdown('![foo](foo.png)', o)).toEqual(
      '<img src="foo.png" alt="foo" />'
    )
    expect(barkdown('![](foo.png)', o)).toEqual('<img src="foo.png" alt="" />')
  })
  it('images within links', () => {
    expect(barkdown('[![](toc.png)](#toc)', o)).toEqual(
      '<a href="#toc"><img src="toc.png" alt="" /></a>'
    )
    expect(barkdown('[![a](a.png)](#a) [![b](b.png)](#b)', o)).toEqual(
      '<a href="#a"><img src="a.png" alt="a" /></a> <a href="#b"><img src="b.png" alt="b" /></a>'
    )
  })

  /**
   * Lists
   */
  it('unordered lists *', () => {
    expect(barkdown('* One\n* Two')).toEqual(
      '<ul><li>One</li><li>Two</li></ul>'
    )
  })
  it('unordered lists -', () => {
    expect(barkdown('- One\n- Two')).toEqual(
      '<ul><li>One</li><li>Two</li></ul>'
    )
  })
  it('unordered list +', () => {
    expect(barkdown('+ One\n+ Two')).toEqual(
      '<ul><li>One</li><li>Two</li></ul>'
    )
  })
  it('unordered lists with mixed bullet', () => {
    expect(barkdown('+ One\n* Two\n- Three')).toEqual(
      '<ul><li>One</li><li>Two</li><li>Three</li></ul>'
    )
  })
  it('nested unordered lists', () => {
    const list = `
- One
  - Two
`
    expect(barkdown(list)).toEqual('<ul><li>One<ul><li>Two</li></ul></li></ul>')
  })
  it('ordered lists', () => {
    expect(barkdown('1. Ordered\n2. Lists\n4. Numbers are ignored')).toEqual(
      '<ol><li>Ordered</li><li>Lists</li><li>Numbers are ignored</li></ol>'
    )
  })

  /**
   * Line breaks
   */
  it('two new lines as line breaks', () => {
    expect(barkdown('Something with\n\na line break', o)).toEqual(
      'Something with<br />a line break'
    )
  })
  it('two spaces as a line break', () => {
    expect(barkdown('Something with  \na line break', o)).toEqual(
      'Something with<br />a line break'
    )
  })

  /**
   * Code
   */
  it('inline code', () => {
    expect(barkdown('Code `var a = 1`', o)).toEqual(
      'Code <code>var a = 1</code>'
    )
  })
  it('escapes inline code', () => {
    expect(barkdown('a `<">` b', o)).toEqual('a <code>&lt;&quot;&gt;</code> b')
  })
  it('code block with backticks', () => {
    expect(
      barkdown('```\nfunction codeBlocks() {\n\treturn "Foo";\n}\n```')
    ).toEqual(
      '<pre class="code"><code>function codeBlocks() {\n\treturn &quot;Foo&quot;;\n}</code></pre>'
    )

    expect(
      barkdown('```js\nfunction codeBlocks() {\n\treturn "Foo";\n}\n```')
    ).toEqual(
      '<pre class="code js"><code class="language-js">function codeBlocks() {\n\treturn &quot;Foo&quot;;\n}</code></pre>'
    )
  })
  it.todo('code blocks with tabs', () => {
    expect(barkdown('\tvar a = 1')).toEqual(
      '<pre class="code poetry"><code>var a = 1</code></pre>'
    )
  })
  it('escapes code blocks', () => {
    expect(barkdown('```\n<foo>\n```')).toEqual(
      '<pre class="code"><code>&lt;foo&gt;</code></pre>'
    )
  })

  /**
   * Blockquotes
   */
  it('blockquotes', () => {
    expect(barkdown('> To be or not to be')).toEqual(
      '<blockquote>To be or not to be</blockquote>'
    )
  })
  it('inline formatting in blockquotes', () => {
    expect(barkdown('> To be or __not__ to be')).toEqual(
      '<blockquote>To be or <strong>not</strong> to be</blockquote>'
    )
  })
  it('lists within blockquotes', () => {
    const md = `
> - one
> - two
> - **three**
hello
`
    expect(barkdown(md, o)).toEqual(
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
    expect(barkdown(md)).toEqual(
      '<blockquote><ul><li>one</li><li>two</li><li><strong>three</strong></li></ul></blockquote><p>hello</p>'
    )
  })

  /**
   * Thematic breaks
   */
  it('thematic breaks: ---', () => {
    expect(barkdown('foo\n\n---\nbar', o)).toEqual('foo<hr />bar')
    expect(barkdown('foo\n\n---  \nbar', o)).toEqual('foo<hr />bar')
    expect(barkdown('foo\n\n   ---\nbar', o)).toEqual('foo<hr />bar')
    expect(barkdown('foo\n\n- - -\nbar', o)).toEqual('foo<hr />bar')
    expect(barkdown('foo\n\n   - - -\nbar', o)).toEqual('foo<hr />bar')
    expect(barkdown('foo\n\n----\nbar', o)).toEqual('foo<hr />bar')
    expect(barkdown('> foo\n\n---\nbar', o)).toEqual(
      '<blockquote>foo</blockquote><hr />bar'
    )
  })
  it('thematic breaks: * * *', () => {
    expect(barkdown('foo\n***\nbar', o)).toEqual('foo<hr />bar')
    expect(barkdown('foo\n* * *\nbar', o)).toEqual('foo<hr />bar')
    expect(barkdown('foo\n  * * *\nbar', o)).toEqual('foo<hr />bar')
    expect(barkdown('foo\n   * * *   \nbar', o)).toEqual('foo<hr />bar')
    expect(barkdown('foo\n* * * *\nbar', o)).toEqual('foo<hr />bar')
    expect(barkdown('> foo\n\n* * *\nbar', o)).toEqual(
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
    expect(barkdown(input)).toEqual(expected)
    expect(barkdown(input)).toEqual(expected)
    expect(barkdown(input)).toEqual(expected)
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
