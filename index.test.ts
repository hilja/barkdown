import { barkdown as b } from './index.js'

const o = { inline: true }

describe('barkdown', () => {
  /**
   * Paragraph wraps and inline rendering mode
   */
  describe('paragraphs', () => {
    it('wraps single line to a paragraphs', () => {
      expect(b('Foo bar baz')).toBe('<p>Foo bar baz</p>')
      expect(b('\n\nFoo bar baz\n\n')).toBe('<p>Foo bar baz</p>')
    })
    it('wraps each line line to a paragraph', () => {
      expect(b('Foo\n\nBar\n\nBaz')).toBe('<p>Foo</p><p>Bar</p><p>Baz</p>')
      expect(b(`Foo\n\n\n\nBar`)).toBe('<p>Foo</p><p>Bar</p>')
      expect(b(`   Foo\n\nBar`)).toBe('<p>Foo</p><p>Bar</p>')
    })
    it('wrap two \\n separated lines each to paragraph', () => {
      expect(b('Foo\nBar\n\nBaz\nBat')).toBe('<p>Foo\nBar</p><p>Baz\nBat</p>')
    })
    it('don’t wrap \\n lines to paragraph', () => {
      expect(b(`Foo\nBar\nBaz`)).toBe('<p>Foo\nBar\nBaz</p>')
    })
    it('skip leading whitespace in \\n lines', () => {
      expect(b(`  Foo\n  Bar\nBaz`)).toBe('<p>Foo\nBar\nBaz</p>')
    })
    it('wrap two \\n separated lines each to paragraph', () => {
      expect(b(`Foo\nBar\n\nBaz\nBat`)).toBe('<p>Foo\nBar</p><p>Baz\nBat</p>')
    })
    it('does not wrap to a paragraph if inline option', () => {
      expect(b(`Foo\n\nbar\n\nbaz`, o)).toBe('Foo<br />bar<br />baz')
      expect(b('Foo bar baz', o)).toBe('Foo bar baz')
    })
    it('hard line break: two spaces or a \\', () => {
      expect(b('Foo\\\nbar')).toBe('<p>Foo<br />bar</p>')
      // Should trim excess spaces
      expect(b('Foo                \nbar')).toBe('<p>Foo<br />bar</p>')
    })
  })

  /**
   * Inline tokens
   */
  describe('inline tokens', () => {
    it('bold: **', () => {
      expect(b('Foo **bar** baz', o)).toBe('Foo <strong>bar</strong> baz')
    })
    it('bold: __', () => {
      expect(b('Foo __bar__ baz', o)).toBe('Foo <strong>bar</strong> baz')
    })
    it('italics: *', () => {
      expect(b('Foo *bar* baz', o)).toBe('Foo <em>bar</em> baz')
    })
    it('italics: _', () => {
      expect(b('Foo _bar_ baz', o)).toBe('Foo <em>bar</em> baz')
    })
    it('strike through: ~~', () => {
      expect(b('Foo ~~bar~~ baz', o)).toBe('Foo <s>bar</s> baz')
    })
    it('ignores words with special formatting', () => {
      expect(b('Foo bar*baz', o)).toBe('Foo bar*baz')
      expect(b('Foo bar_baz', o)).toBe('Foo bar_baz')
      expect(b('Foo bar**baz', o)).toBe('Foo bar**baz')
      expect(b('Foo bar__baz', o)).toBe('Foo bar__baz')
    })
    it('matching closers for formatting markers', () => {
      expect(b('*foo', o)).toBe('*foo')
      expect(b('_foo', o)).toBe('_foo')
      expect(b('**foo', o)).toBe('**foo')
      expect(b('__foo', o)).toBe('__foo')
      expect(b('foo*', o)).toBe('foo*')
      expect(b('foo_', o)).toBe('foo_')
      expect(b('foo**', o)).toBe('foo**')
      expect(b('foo__', o)).toBe('foo__')
      expect(b('[some **bold](#winning)', o)).toBe(
        '<a href="#winning">some **bold</a>'
      )
      expect(b('`foo', o)).toBe('`foo')
    })
    it('treats standalone formatting markers as literal text', () => {
      expect(b('*', o)).toBe('*')
      expect(b('_', o)).toBe('_')
      expect(b('**', o)).toBe('**')
      expect(b('__', o)).toBe('__')
      expect(b('>', o)).toBe('>')
      expect(b('`', o)).toBe('`')
    })
  })

  /**
   * Escapes
   */
  describe('escapes', () => {
    it('do not parse escaped markdown', () => {
      expect(b('Foo \\_bar_ baz', o)).toBe('Foo _bar_ baz')
    })
    it('only first char in ** or __ should be escaped', () => {
      expect(b('Fo \\**bar** baz', o)).toBe('Fo *<em>bar</em>* baz')
      expect(b('Fo \\__bar__ baz', o)).toBe('Fo _<em>bar</em>_ baz')
    })
    it('escaping formatting and link markers keeps them literal', () => {
      expect(b('\\*foo\\*', o)).toBe('*foo*')
      expect(b('\\[foo](/bar)', o)).toBe('[foo](/bar)')
      expect(b('foo \\~~bar~~ baz', o)).toBe('foo ~~bar~~ baz')
    })
  })

  /**
   * Headings
   */
  describe('headings', () => {
    it('setex h1 headings', () => {
      expect(b('Foo\n===')).toBe('<h1>Foo</h1>')
      expect(b('Foo\n= =', o)).toBe('Foo= =')
      expect(b('Foo\n= =')).toBe('<p>Foo\n= =</p>')
      expect(b('Foo\n=', o)).toBe('<h1>Foo</h1>')
      expect(b('   Foo\n=', o)).toBe('<h1>Foo</h1>')
      expect(b('Foo\n   =', o)).toBe('<h1>Foo</h1>')
      expect(b('Foo\n=     ', o)).toBe('<h1>Foo</h1>')
      expect(b('Foo\n=x', o)).toBe('Foo=x')
    })
    it('links in headings', () => {
      const link = '# Foo [bar **baz**](https://example.com)'
      const refLink = '# Foo [bar]\n\n[bar]: https://example.com'
      expect(b(link)).toBe(
        '<h1>Foo <a href="https://example.com/">bar <strong>baz</strong></a></h1>'
      )
      expect(b(refLink)).toBe(
        '<h1>Foo <a href="https://example.com/">bar</a></h1>'
      )
    })
    it('setex h2 headings', () => {
      // Not a thematic break
      expect(b('Foo\n---')).toBe('<h2>Foo</h2>')
      // Is a thematic break if two new lines
      expect(b('Foo\n\n---')).toBe('<p>Foo</p><hr />')
      expect(b('Foo\n- -', o)).toBe('Foo- -')
      expect(b('Foo\n-', o)).toBe('<h2>Foo</h2>')
      expect(b('   Foo\n-', o)).toBe('<h2>Foo</h2>')
      expect(b('Foo\n   -', o)).toBe('<h2>Foo</h2>')
      expect(b('Foo\n-     ', o)).toBe('<h2>Foo</h2>')
      expect(b('Foo\n-x', o)).toBe('Foo-x')
    })
    it('setex h2 should render an hr if after a list', () => {
      expect(b(`- One\n---\n- Two`)).toBe(
        '<ul><li>One</li></ul><hr /><ul><li>Two</li></ul>'
      )
    })
    it('setex h2 should render an hr if after an atx heading', () => {
      expect(b(`# Head\n---\n# Head`)).toBe('<h1>Head</h1><hr /><h1>Head</h1>')
    })
    it('setex h2 as hr if after blockquote heading', () => {
      expect(b(`> Block\n---`)).toBe('<blockquote>Block</blockquote><hr />')
    })
    it('atx h1 headings', () => {
      expect(b('# Foo bar baz')).toBe('<h1>Foo bar baz</h1>')
    })
    it('atx h2 headings', () => {
      expect(b('## Foo bar baz')).toBe('<h2>Foo bar baz</h2>')
    })
    it('atx h3 headings', () => {
      expect(b('### Foo bar baz')).toBe('<h3>Foo bar baz</h3>')
    })
    it('atx needs a space after #', () => {
      expect(b('#Foo bar baz')).toBe('<p>#Foo bar baz</p>')
    })
    it('atx can be escaped', () => {
      expect(b('\\### Foo bar')).toBe('<p>### Foo bar</p>')
    })
    it('atx ignores trailing and leading spaces', () => {
      expect(b('##    Foo bar      ')).toBe('<h2>Foo bar</h2>')
    })
    it('atx can be indented 3 spaces', () => {
      expect(b(' ### Foo\n  ## Bar\n   # Baz')).toBe(
        '<h3>Foo</h3><h2>Bar</h2><h1>Baz</h1>'
      )
    })
    it('atx closing sequence', () => {
      expect(b('## Foo ##')).toBe('<h2>Foo</h2>')
      expect(b('## Foo \\##')).toBe('<h2>Foo ##</h2>')
      expect(b('## Foo##')).toBe('<h2>Foo##</h2>')
      expect(b('## Foo    ##   ###  ###')).toBe('<h2>Foo</h2>')
      expect(b('## Foo ## a')).toBe('<h2>Foo ## a</h2>')
    })
    it('atx inline styles', () => {
      expect(b('## Foo _bar_ **baz**')).toBe(
        '<h2>Foo <em>bar</em> <strong>baz</strong></h2>'
      )
      expect(b('## Foo `bar`')).toBe('<h2>Foo <code>bar</code></h2>')
    })
    it('numbered heading text renders headings (not ordered lists)', () => {
      expect(b('# 1. I')).toBe('<h1>1. I</h1>')
      expect(b('## 2. Like')).toBe('<h2>2. Like</h2>')
      expect(b('### 2.1 Tiny')).toBe('<h3>2.1 Tiny</h3>')
      expect(b('#### 2.2 baz')).toBe('<h4>2.2 baz</h4>')
    })
    it('atx headings can be empty', () => {
      expect(b('##')).toBe('<h2></h2>')
      expect(b('## ##')).toBe('<h2></h2>')
    })
  })

  /**
   * Links
   */
  describe('links', () => {
    it('external', () => {
      expect(b('[link](https://example.com)', o)).toBe(
        '<a href="https://example.com/">link</a>'
      )
      expect(b('[link](https://example.com)')).toBe(
        '<p><a href="https://example.com/">link</a></p>'
      )
    })
    it('target blank', () => {
      expect(b('[link](https://example.com)', { targetBlank: true })).toBe(
        '<p><a href="https://example.com/" target="_blank" rel="noreferrer">link</a></p>'
      )
    })
    it('internal', () => {
      expect(b('[link](/foo)')).toBe('<p><a href="/foo">link</a></p>')
      expect(b('[link](/foo)', o)).toBe('<a href="/foo">link</a>')
    })
    it(' anchor', () => {
      expect(b('[link](#bar)')).toBe('<p><a href="#bar">link</a></p>')
    })
    it('with a space between text and parens should not work', () => {
      expect(b('[link] (#bar)')).toBe('<p>[link] (#bar)</p>')
    })
    it('with titles', () => {
      const expected = '<p><a href="/foo" title="foo">link</a></p>'
      expect(b('[link](/foo "foo")')).toBe(expected)
      expect(b('[link](/foo "foo" "ignored")')).toBe(expected)
      expect(b('[link](</foo> "foo")')).toBe(expected)
      expect(b('[link](/foo "  foo   ")')).toBe(expected)
      expect(b('[link](/foo  "foo")')).toBe(expected)
      expect(b('[link](/foo   "foo"  )')).toBe(expected)
      expect(b("[link](/foo 'foo')")).toBe(expected)
      expect(b("[link](/foo  'foo'  )")).toBe(expected)
      expect(b('[link](/foo (foo))')).toBe(expected)
      expect(b('[link](/foo  (foo)  )')).toBe(expected)
    })
    it('with tab-separated titles', () => {
      const expected = '<p><a href="/foo" title="foo">link</a></p>'
      const tab = String.fromCharCode(9)
      expect(b(`[link](/foo${tab}"foo")`)).toBe(expected)
      expect(b(`[link](/foo${tab}${tab}"foo")`)).toBe(expected)
    })
    it('with spaces should not render', () => {
      expect(b('[link](/foo bar)')).toBe('<p>[link](/foo bar)</p>')
      expect(b('[link](/foo bar "title")')).toBe(
        '<p>[link](/foo bar "title")</p>'
      )
    })
    it('with spaces in pointy brackets should render', () => {
      expect(b('[link](</foo bar> "foo")')).toBe(
        '<p><a href="/foo%20bar" title="foo">link</a></p>'
      )
    })
    it('where label is img', () => {
      expect(b('[![](foo.png)](#foo)')).toBe(
        '<p><a href="#foo"><img src="foo.png" alt="" /></a></p>'
      )
      // With alt text
      expect(b('[![a](a.png)](#a) [![b](b.png)](#b)')).toBe(
        '<p><a href="#a"><img src="a.png" alt="a" /></a> <a href="#b"><img src="b.png" alt="b" /></a></p>'
      )
    })
    it('with empty url should render', () => {
      expect(b('[link]()')).toBe('<p><a href="">link</a></p>')
    })
    it('with empty url in pointy brackets should render', () => {
      expect(b('[link](<>)')).toBe('<p><a href="">link</a></p>')
      expect(b('[link](<> "foo")')).toBe(
        '<p><a href="" title="foo">link</a></p>'
      )
    })
    it('which are completely empty', () => {
      expect(b('[]()')).toBe('<p><a href=""></a></p>')
    })
    it('can’t have line endings', () => {
      expect(b('[link](/foo\nbar)')).toBe('<p>[link](/foo\nbar)</p>')
    })
    it('escapes in hrefs are encoded', () => {
      expect(b('[link](/foo\\bar)')).toBe(
        '<p><a href="/foo%5Cbar">link</a></p>'
      )
    })
    it('with balanced brackets should work', () => {
      expect(b('[link [foo [bar]]](/uri)')).toBe(
        '<p><a href="/uri">link [foo [bar]]</a></p>'
      )
    })
    it('with unbalanced brackets should not work', () => {
      expect(b('[link [foo bar]]](/uri)')).toBe(
        '<p>[link [foo bar]]](/uri)</p>'
      )
      expect(b('[link] bar](/uri)')).toBe('<p>[link] bar](/uri)</p>')
      expect(b('[link [bar](/uri)')).toBe('<p>[link <a href="/uri">bar</a></p>')
    })
    it('with escaped unbalanced brackets should work', () => {
      expect(b('[link \\[bar](/uri)')).toBe(
        '<p><a href="/uri">link [bar</a></p>'
      )
    })
    it('hrefs with escaped brackets should work', () => {
      expect(b('[link](/foo\\[bar)')).toBe(
        '<p><a href="/foo%5Bbar">link</a></p>'
      )
    })
    it('malformed links degrade predictably', () => {
      expect(b('[link](/foo')).toBe('<p>[link](/foo</p>')
      expect(b('[link(/foo)')).toBe('<p>[link(/foo)</p>')
      expect(b('[link][]')).toBe('<p>[link][]</p>')
      expect(b('[link](/foo))')).toBe('<p><a href="/foo">link</a>)</p>')
    })
  })

  /**
   * Reference links
   */
  describe('reference links', () => {
    it('references', () => {
      const expected = '<p>hello <a href="https://example.com/">World</a></p>'
      expect(b('hello [World]\n[world]: https://example.com')).toBe(expected)
      expect(b('\n\nhello [World]\n[world]: https://example.com')).toBe(
        expected
      )
      expect(b('\n\nhello [World][foo]\n[foo]: https://example.com')).toBe(
        expected
      )
    })
    it('formatting should not work', () => {
      expect(b('hello [**World**]!\n[world]: https://example.com')).toBe(
        '<p>hello [**World**]!</p>'
      )
    })
    it('orphaned references as text', () => {
      expect(b('\nhello [World]!\n[world_x]: https://example.com')).toBe(
        '<p>hello [World]!</p>'
      )
    })
    it('no excessive linebreaks', () => {
      expect(b('\nhello [World]!\n\n[world]: https://example.com', o)).toBe(
        'hello <a href="https://example.com/">World</a>!'
      )
    })
  })

  /**
   * Images
   */
  describe('images', () => {
    it('renders images', () => {
      expect(b('![foo](foo.png)', o)).toBe('<img src="foo.png" alt="foo" />')
      expect(b('![](foo.png)', o)).toBe('<img src="foo.png" alt="" />')
    })
  })

  /**
   * Lists
   */
  describe('lists', () => {
    it('unordered: *', () => {
      expect(b('* One\n* Two')).toBe('<ul><li>One</li><li>Two</li></ul>')
    })
    it('unordered: -', () => {
      expect(b('- One\n- Two')).toBe('<ul><li>One</li><li>Two</li></ul>')
    })
    it('unordered: +', () => {
      expect(b('+ One\n+ Two')).toBe('<ul><li>One</li><li>Two</li></ul>')
    })
    it('unordered: mixed bullet', () => {
      expect(b('+ One\n* Two\n- Three')).toBe(
        '<ul><li>One</li><li>Two</li><li>Three</li></ul>'
      )
    })
    it('nested unordered', () => {
      const list = `
- One
  - Two
`
      expect(b(list)).toBe('<ul><li>One<ul><li>Two</li></ul></li></ul>')
    })
    it('dedents nested lists to the correct parent', () => {
      const list = `
- One
  - Two
    - Three
  - Four
- Five
`
      expect(b(list)).toBe(
        '<ul><li>One<ul><li>Two<ul><li>Three</li></ul></li><li>Four</li></ul></li><li>Five</li></ul>'
      )
    })
    it('supports mixed ordered and unordered nested lists', () => {
      const list = `
- One
  1. Two
  2. Three
- Four
`
      expect(b(list)).toBe(
        '<ul><li>One<ol><li>Two</li><li>Three</li></ol></li><li>Four</li></ul>'
      )
    })
    it('dedents nested lists back to an ordered root', () => {
      const list = `
1. One
   - Two
2. Three
`
      expect(b(list)).toBe(
        '<ol><li>One<ul><li>Two</li></ul></li><li>Three</li></ol>'
      )
    })
    it('ordered lists', () => {
      expect(b('1. Ordered\n2. Lists\n4. Numbers are ignored')).toBe(
        '<ol><li>Ordered</li><li>Lists</li><li>Numbers are ignored</li></ol>'
      )
    })
  })
  /**
   * Code spans
   */
  describe('code spans', () => {
    it('single backticks', () => {
      expect(b('Some `code`')).toBe('<p>Some <code>code</code></p>')
    })
    it('opened and closed by equal amount of backticks', () => {
      expect(b('``code``')).toBe('<p><code>`code`</code></p>')
      expect(b('```code```')).toBe('<p><code>``code``</code></p>')
      expect(b('``foo ` bar``')).toBe('<p><code>foo ` bar</code></p>')
      expect(b('` a`')).toBe('<p><code> a</code></p>')
      // Renders literal backticks because not closed properly
      expect(b('```foo``')).toBe('<p>```foo``</p>')
      expect(b('`foo')).toBe('<p>`foo</p>')
      expect(b('` `` `')).toBe('<p><code>``</code></p>')
      expect(b('`  ``  `')).toBe('<p><code> `` </code></p>')
    })
    it('previous opening should be ignored if new open/close pair found', () => {
      expect(b('`foo``bar``')).toBe('<p>`foo<code>bar</code></p>')
    })
    it('no hard breaks', () => {
      expect(b('``\nfoo\nbar  \nbaz\n``')).toBe(
        '<p><code>foo bar   baz</code></p>'
      )
    })
    it('keeps unicode spaces and tabs', () => {
      const U20 = String.fromCharCode(20)
      const U9 = String.fromCharCode(9)
      expect(b(`\`${U20}b${U20}\``)).toBe(`<p><code>${U20}b${U20}</code></p>`)
      expect(b(`\`${U9}b${U9}\``)).toBe(`<p><code>${U9}b${U9}</code></p>`)
    })
    it('line endings are converted to spaces', () => {
      expect(b('`foo\nbar\nbaz`')).toBe('<p><code>foo bar baz</code></p>')
      // But spaces after line endings are kept
      expect(b('`foo\nbar\n   baz`')).toBe('<p><code>foo bar    baz</code></p>')
      expect(b('``\nfoo \n``')).toBe('<p><code>foo </code></p>')
    })
    it('interior spaces are not collapsed', () => {
      expect(b('`foo    baz`')).toBe('<p><code>foo    baz</code></p>')
      expect(b('`foo   bar \nbaz`')).toBe('<p><code>foo   bar  baz</code></p>')
    })
    it('surrounding spaces are collapsed', () => {
      // Only spaces, not unicode whitespace
      expect(b('` foo bar `')).toBe('<p><code>foo bar</code></p>')
    })
    it('surrounding spaces collapsed only if equal on both sides', () => {
      expect(b('` foo bar`')).toBe('<p><code> foo bar</code></p>')
      expect(b('`  foo bar`')).toBe('<p><code>  foo bar</code></p>')
    })
    it('backslashes are treated literally', () => {
      expect(b('`foo\\`bar`')).toBe('<p><code>foo\\</code>bar`</p>')
    })
    it.todo('Code spans have higher precedence than any other inline constructs', () => {
      expect(b('*foo`*`')).toBe('<p>*foo<code>*</code></p>')
      expect(b('[not a `link](/foo`)')).toBe(
        '<p>[not a <code>link](/foo</code>)</p>'
      )
      expect(b('`<a href="`">`')).toBe(
        '<p><code>&lt;a href=&quot;</code>&quot;&gt;`</p>'
      )
      expect(b('<a href="`">`')).toBe('<p><a href="`">`</p>')
    })
    it('inline code is escaped', () => {
      expect(b('a `<">` b')).toBe('<p>a <code>&lt;&quot;&gt;</code> b</p>')
    })
  })

  /**
   * Code blocks
   */
  describe('code blocks', () => {
    it('code block with backticks', () => {
      expect(b('```\nfunction code() {\n\treturn "Foo";\n}\n```')).toBe(
        '<pre class="code"><code>function code() {\n\treturn &quot;Foo&quot;;\n}</code></pre>'
      )
      expect(b('```js\nfunction code() {\n\treturn "Foo";\n}\n```')).toBe(
        '<pre class="code js"><code class="language-js">function code() {\n\treturn &quot;Foo&quot;;\n}</code></pre>'
      )
    })
    it('code block with tildes', () => {
      expect(b('~~~\nfunction code() {\n\treturn "Foo";\n}\n~~~')).toBe(
        '<pre class="code"><code>function code() {\n\treturn &quot;Foo&quot;;\n}</code></pre>'
      )
      expect(b('~~~js\nfunction code() {\n\treturn "Foo";\n}\n~~~')).toBe(
        '<pre class="code js"><code class="language-js">function code() {\n\treturn &quot;Foo&quot;;\n}</code></pre>'
      )
    })
    it('indented code blocks', () => {
      expect(b("    var foo = 'bar'\n    var bar = 'foo'")).toBe(
        `<pre class="code"><code>var foo = 'bar'\nvar bar = 'foo'</code></pre>`
      )
    })
    it('escapes code blocks', () => {
      expect(b('```\n<foo>\n```')).toBe(
        '<pre class="code"><code>&lt;foo&gt;</code></pre>'
      )
    })
  })

  /**
   * Blockquotes
   */
  describe('blockquotes', () => {
    it('blockquotes', () => {
      expect(b('> Foo bar baz')).toBe('<blockquote>Foo bar baz</blockquote>')
    })
    it('blockquotes, multiline', () => {
      expect(b('> Foo\n> bar\n> baz')).toBe(
        '<blockquote>Foo\nbar\nbaz</blockquote>'
      )
    })
    it('inline formatting in blockquotes', () => {
      expect(b('> Foo __bar__ baz')).toBe(
        '<blockquote>Foo <strong>bar</strong> baz</blockquote>'
      )
    })
    it('headings within blockquote', () => {
      const md = `
> # foo
> ## bar
> ### baz`
      expect(b(md)).toBe(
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
      expect(b(md, o)).toBe(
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
      expect(b(md)).toBe(
        '<blockquote><ul><li>one</li><li>two</li><li><strong>three</strong></li></ul></blockquote><p>hello</p>'
      )
    })
    it('setex heading in blockquote', () => {
      const md = `
> Foo
> ===
> Bar`
      expect(b(md)).toBe('<blockquote><h1>Foo</h1>Bar</blockquote>')
    })
    it('setex h2 in blockquote should not render an hr', () => {
      const md = `
> Foo
> ---
> Bar`
      expect(b(md)).toBe('<blockquote><h2>Foo</h2>Bar</blockquote>')
    })
    it('code block in blockquote', () => {
      const md = '> ```\n> const foo = "bar"\n> ```'
      expect(b(md)).toBe(
        '<blockquote><pre class="code"><code>const foo = &quot;bar&quot;</code></pre></blockquote>'
      )
    })
    it('thematic break in blockquote', () => {
      expect(b('> ---')).toBe('<blockquote><hr /></blockquote>')
      expect(b('> * * *')).toBe('<blockquote><hr /></blockquote>')
    })
    it('mixed block rules in blockquote', () => {
      const md =
        '> Foo\n> ===\n> - one\n> - two\n> ```\n> const foo = "bar"\n> ```'
      expect(b(md)).toBe(
        '<blockquote><h1>Foo</h1><ul><li>one</li><li>two</li></ul><pre class="code"><code>const foo = &quot;bar&quot;</code></pre></blockquote>'
      )
    })
    it('thematic break followed by setex heading in blockquote', () => {
      const md = '> ---\n> Foo\n> ---'
      expect(b(md)).toBe('<blockquote><hr /><h2>Foo</h2></blockquote>')
    })
    it('mixed inline text and lists in blockquotes', () => {
      const md = `
> Foo
> - one
> - two
> Bar
`
      expect(b(md)).toBe(
        '<blockquote>Foo<ul><li>one</li><li>two</li></ul>Bar</blockquote>'
      )
    })
    it('handles thematic breaks, inline text, and lists in blockquotes', () => {
      const md = `
> Foo
> ---
> Bar
> - baz
`
      expect(b(md)).toBe(
        '<blockquote><h2>Foo</h2>Bar<ul><li>baz</li></ul></blockquote>'
      )
    })
  })

  /**
   * Thematic breaks
   */
  describe('thematic breaks', () => {
    it('thematic break: ---', () => {
      expect(b('foo\n\n---', o)).toBe('foo<hr />')
      expect(b('foo\n\n---')).toBe('<p>foo</p><hr />')
      expect(b('foo\n\n---\nbar', o)).toBe('foo<hr />bar')
      expect(b('foo\n\n---\nbar')).toBe('<p>foo</p><hr /><p>bar</p>')
      expect(b('foo\n---\nbar', o)).toBe('<h2>foo</h2>bar') // Should be a heading
      expect(b('foo\n\n---  \nbar', o)).toBe('foo<hr />bar')
      expect(b('foo\n\n   ---\nbar', o)).toBe('foo<hr />bar')
      expect(b('foo\n\n- - -\nbar', o)).toBe('foo<hr />bar')
      expect(b('foo\n\n   - - -\nbar', o)).toBe('foo<hr />bar')
      expect(b('foo\n\n----\nbar', o)).toBe('foo<hr />bar')
      expect(b('> foo\n\n---\nbar', o)).toBe(
        '<blockquote>foo</blockquote><hr />bar'
      )
    })
    it('thematic break: * * *', () => {
      expect(b('foo\n***\nbar', o)).toBe('foo<hr />bar')
      expect(b('foo\n* * *\nbar', o)).toBe('foo<hr />bar')
      expect(b('foo\n  * * *\nbar', o)).toBe('foo<hr />bar')
      expect(b('foo\n   * * *   \nbar', o)).toBe('foo<hr />bar')
      expect(b('foo\n* * * *\nbar', o)).toBe('foo<hr />bar')
      expect(b('> foo\n\n* * *\nbar', o)).toBe(
        '<blockquote>foo</blockquote><hr />bar'
      )
    })
  })

  /**
   * Markdown in HTML
   */
  describe('html', () => {
    it('no markdown inside html tags', () => {
      expect(b('<html>foo **bar**</html>')).toBe(
        '<p><html>foo **bar**</html></p>'
      )
    })
    it('no markdown inside html attributes', () => {
      expect(b('<html class="**bold**">foo</html>')).toBe(
        '<p><html class="**bold**">foo</html></p>'
      )
      expect(b('<html class="`code`">foo</html>')).toBe(
        '<p><html class="`code`">foo</html></p>'
      )
    })
    it('no markdown inside html tags with attributes', () => {
      expect(b('<div class="note" data-id="123">foo **bar** _baz_</div>')).toBe(
        '<p><div class="note" data-id="123">foo **bar** _baz_</div></p>'
      )
    })
    it('no markdown inside custom html tags', () => {
      expect(b('<x-widget foo="bar">foo **bar** [baz](#qux)</x-widget>')).toBe(
        '<p><x-widget foo="bar">foo **bar** [baz](#qux)</x-widget></p>'
      )
    })
    it('html should keep whitespace', () => {
      expect(b('<a  /><b2 \ndata="foo" >')).toBe(
        '<p><a  /><b2 \ndata="foo" ></p>'
      )
    })
  })

  /**
   * Repeated structures
   */
  describe('repeated structures', () => {
    it('parses the same markdown repeatedly without leaking regex state', () => {
      const input = '> - one\n> - **two**\n\nFoo bar baz\n---'
      const expected =
        '<blockquote><ul><li>one</li><li><strong>two</strong></li></ul></blockquote><h2>Foo bar baz</h2>'
      expect(b(input)).toBe(expected)
      expect(b(input)).toBe(expected)
      expect(b(input)).toBe(expected)
    })
    it('parses nested markdown structures repeatedly', () => {
      const input = '# Foo [bar baz]\n\n[bar baz]: https://example.com'
      const expected = '<h1>Foo <a href="https://example.com/">bar baz</a></h1>'
      expect(Array.from({ length: 5 }, () => b(input, o))).toStrictEqual([
        expected,
        expected,
        expected,
        expected,
        expected,
      ])
    })
  })
})
