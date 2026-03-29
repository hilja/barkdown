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

  // oxlint-disable-next-line vitest/warn-todo
  it.todo('parses reference links without creating excessive linebreaks', () => {
    expect(
      barkdown('\nhello [World]!\n\n[world]: https://example.com', opts)
    ).toEqual('hello <a href="https://example.com">World</a>!')
  })
})
