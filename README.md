# Barkdown

A small but capable Markdown parser. Spiritual successor to
[Snarkdown](https://github.com/developit/snarkdown).

## Goals

- **Small (not tiny) markdown parser:** use in frontend without bloat-stress
- **Readability and hackability over [full spec](https://spec.commonmark.org/)
  coverage:** but handling ~90% of everyday Markdown parsing needs
- **Trusted Markdown in, trusted HTML out:** always sanitize your inputs (good
  light-weight sanitizer: [unsane](https://github.com/mpopv/unsane))
- **Single file:** copy it to your project and add features or remove things you
  don't need

## Features

- Setex headings
- ATX headings (with closing sequence)
- Fenced code blocks (with class names)
- Indented code blocks
- Ref links
- Image links
- Nested lists
- Escapes
- Hard line breaks with double spaces of backslash
- Markdown parsing in blockquotes
- Markdown not parsed in html elements
- See `index.test.ts`

This parsed has a special feature: inline mode.

```js
barkdown('Foo [bar](/bar)', { inline: true })
```

Normally this renders `<p>Foo <a href='/bar'>bar</a></p>`, but with inline mode
enabled it skips the paragraph wrap `Foo <a href='/bar'>bar</a>`. This is handy
when you're renderings single paragraph Markdown as part of an app layout for
example, and you rather provide your own wrapper.

You should not use inline mode when rendering anything with more than a single
paragraph, like blog post or an about page.

## Usage

```js
import { barkdown } from 'barkdown'

const html = barkdown('Foo [bar](/bar)', {
  inline: true, // Default false, no paragraph wraps
  targetBlank: true, // Default false, open links to target _blank
})
```

## To do

- [ ] Tables
- [ ] Checkbox lists
- [ ] More spec compliant html handling
- [ ] More spec compliant inline code
- [ ] Auto-links

If you find any quirks or want some features please open and issue or drop a pr.

## Development

There are two sets of tests:

- `pnpm test:common` runs the CommonMark test suite using a custom reporter
- `pnpm test:unit` runs the in-source tests in `index.ts`
