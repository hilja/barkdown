# Barkdown

A small Markdown-to-HTML parser with no runtime dependencies. The complete
implementation lives in `index.ts`, so you can copy it into a project.

**14.27 kB minified / 5.97 kB gzip**, including the small default entity map.
Passes all 652 examples in CommonMark 0.31.2. Complete HTML5 named-entity
coverage is available through the optional decoder described below; passing the
example suite alone does not establish complete conformance.

## Usage

```ts
import { barkdown } from '@hil/barkdown'

const html = barkdown('Foo [bar](/bar)', {
  targetBlank: true, // Default false
})
```

`targetBlank` adds `target="_blank" rel="noreferrer"` to links, including links
inside lists and blockquotes and autolinks.

Raw HTML and link schemes pass through. Sanitize the generated HTML before
inserting content from untrusted Markdown into a page.

## Entity decoding

Numeric references are supported internally, including replacement of invalid
Unicode scalar values. The default map contains 16 named references: `AElig`,
`amp`, `apos`, `auml`, `ClockwiseContourIntegral`, `copy`, `Dcaron`,
`DifferentialD`, `frac34`, `gt`, `HilbertSpace`, `lt`, `nbsp`, `ngE`, `ouml`,
and `quot`. Other names remain literal text unless a decoder is supplied.

For the complete HTML5 entity set, provide a decoder such as
[`entities`](https://github.com/fb55/entities):

```ts
import { barkdown } from '@hil/barkdown'
import { decodeHTMLStrict } from 'entities'

barkdown('&euro; [price](/&euro;)', { decodeEntity: decodeHTMLStrict })
```

The callback receives one named reference, including `&` and `;`. Return its
decoded text, or `undefined` to use the built-in fallback. It applies to text,
link and image destinations and titles, image descriptions, and code-fence info
strings. Escaped references, code contents, and raw HTML stay literal. The
optional decoder's bundle size is additional to the core figures above.

In a browser, a reusable textarea also provides complete named decoding:

```ts
const decoder = document.createElement('textarea')
const html = barkdown(markdown, {
  decodeEntity(reference) {
    decoder.innerHTML = reference
    return decoder.value
  },
})
```

## Design

The parser follows the block-then-inline structure described by the
[CommonMark parsing strategy](https://spec.commonmark.org/0.31.2/#appendix-a-parsing-strategy).
All implementation code remains in `index.ts`.

- An explicit stack tracks open block containers. A line cursor tracks visual
  columns and partially consumed tabs without expanding literal tabs in content.
- Paragraphs and headings retain source text until reference definitions have
  been resolved in document order. Lists and blockquotes use the same block
  parser, including lazy paragraph continuation.
- Inline parsing consumes ordinary text in runs. Linked delimiter and bracket
  stacks resolve emphasis and links without reparsing labels or searching and
  splicing an entire token array. Link and image rendering is deferred, so
  nested image descriptions are visited once without repeatedly copying their
  text.
- Short regexes recognize lexical patterns; cursors and stacks handle nesting
  and precedence. Failed backtick and special-HTML searches, indentation runs,
  and thematic-break suffixes are cached. Repeated blank lines reuse stable
  container state.
- Rendering uses an explicit work stack, so deeply nested containers do not
  consume the JavaScript call stack. Text and attribute escaping happens at
  output boundaries.

Regexes and scanning serve different purposes here. Replacing every small regex
with a handwritten loop would add code without removing the repeated work that
made the previous implementation slow. The parser deliberately has no generic
rule registry or plugin dispatch layer.

Bare link destinations support up to 32 nested parentheses. This bounds failed
link searches; CommonMark permits a nesting limit of at least three. The stress
benchmark checks scaling for known adversarial patterns; it does not establish a
linear-time bound for every possible input.

The public exports are `barkdown` and the `Opts` type. The previous low-level
`Scanner` export has been removed; it was an implementation detail and is no
longer used by the parser.

## Development

Use Node.js 26 and pnpm 11.1.1. Run `pnpm install --frozen-lockfile` to install
dependencies. CI runs `pnpm check` and `pnpm pack` on pull requests, pushes to
`main`, and version tags.

```sh
pnpm check           # Formatting, types, lint, tests, and build
pnpm test            # CommonMark examples and public-API regression tests
pnpm test:common     # Watch CommonMark examples with the custom reporter
pnpm test:unit       # Watch public-API regression tests
pnpm typecheck
pnpm lint
pnpm build           # Minified browser ESM and TypeScript declarations
pnpm bench
pnpm bench:stress    # Adversarial inputs at 1,000, 4,000, and 16,000 repetitions
```

The spec suite is pinned to CommonMark 0.31.2. Regression tests additionally run
all examples with CRLF and CR line endings and cover reference precedence,
entity decoding, literal tabs, Unicode boundaries, HTML grammar, nested-link
precedence, deep nesting, long whitespace runs, and failed inline scans.
Autolinks invalidate enclosing Markdown links, following the specification's
prohibition on nested links, including where other parsers emit nested anchors.
Tests are outside the shipped implementation.

To compare versions, save an earlier minified bundle with an `.mjs` extension:

```sh
pnpm bench -- /path/to/before.mjs
```

The benchmark uses the same inputs for both bundles, warms up each parser, and
reports the median of seven samples. Size includes all exports and uses Node's
default gzip settings. It does not include an optional entity decoder.

One local run on Node 26.7.0, in milliseconds per workload:

| Workload                               |  Before | After |
| -------------------------------------- | ------: | ----: |
| All 652 CommonMark examples            |   6.648 | 1.524 |
| Long prose, ~44 kB                     |   6.733 | 0.020 |
| Multiline Markdown, ~18 kB             | 259.432 | 1.016 |
| Nested lists, ~10 kB                   |   5.427 | 1.253 |
| Fenced code, ~44 kB                    |   0.014 | 0.018 |
| Repeated emphasis, ~6 kB               |   9.221 | 0.790 |
| Unmatched brackets, 4 kB               | 225.849 | 0.334 |
| Reference definitions and links, ~5 kB |  35.385 | 0.407 |

The large speedups are synthetic cases that exposed repeated scanning in the old
implementation. Fenced code is slightly slower in this run. Results depend on
the JavaScript engine and workload; the script is included for reproduction. The
original bundle was 28,311 bytes (9,123 gzip); this rewrite is 14,265 bytes
(5,968 gzip), reductions of 50% and 35%, respectively.

The adversarial benchmark additionally exercises whitespace regex failures,
image/link nesting, shared list indentation, repeated blank lines, and
unterminated HTML. A local run of the revised parser, in milliseconds:

| Pattern                                   | 1,000 repetitions | 4,000 | 16,000 |
| ----------------------------------------- | ----------------: | ----: | -----: |
| Interior spaces                           |             0.001 | 0.002 |  0.007 |
| Heading spaces                            |             0.002 | 0.007 |  0.027 |
| Unmatched image openers followed by links |             0.628 | 2.621 | 12.710 |
| Nested image descriptions                 |             0.475 | 2.019 | 10.355 |
| Deep list indentation                     |             0.493 | 2.187 | 14.165 |
| Deep lists followed by blank lines        |             0.617 | 2.481 | 12.422 |
| Unterminated HTML                         |             0.353 | 1.455 |  6.362 |

Use `pnpm bench:stress -- /path/to/before.mjs` to compare saved bundles.

## GitHub releases

Start from a clean `main` synced with `origin/main`. Choose one version bump.
The command pushes directly to `main` and starts publication.

```sh
pnpm release patch   # 0.1.0 → 0.1.1
pnpm release minor   # 0.1.0 → 0.2.0
pnpm release major   # 0.1.0 → 1.0.0
```

The script checks for an existing tag, runs `pnpm check`, bumps `package.json`,
and pushes the version commit and annotated tag together. On a new `vX.Y.Z` tag,
GitHub Actions verifies the package version and reruns CI. Once the checks pass,
it publishes a GitHub release with generated notes and the installable `.tgz`
from `pnpm pack`. Only the release job has write access.

If publication fails after the push, inspect the tag run in Actions and retry
the failed job for transient errors. Running the release script again would bump
the version again. Publishing to npm remains a separate `pnpm pub` step.

## Possible extensions

Tables, task lists, strikethrough, and definition lists are outside CommonMark
and are not included. Extensions would need to preserve the block and inline
precedence rules rather than add another parsing pass over rendered HTML.
