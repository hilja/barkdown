# Barkdown

A small Markdown-to-HTML parser with no runtime dependencies. The complete
implementation lives in `index.ts`, so you can copy it into a project.

Choose a dialect by import path. Both builds have the same API and include the
small default entity map.

| Import              | Minified |    Gzip | Gzip budget |
| ------------------- | -------: | ------: | ----------: |
| `@hil/barkdown`     | 14,232 B | 5,969 B |     6,000 B |
| `@hil/barkdown/gfm` | 16,743 B | 6,972 B |     8,000 B |

The default build passes all 652 examples in CommonMark 0.31.2. Complete HTML5
named-entity coverage is available through the optional decoder described below;
passing the example suite alone does not establish complete conformance.

## Usage

```ts
import { barkdown } from '@hil/barkdown'

const html = barkdown('Foo [bar](/bar)', {
  targetBlank: true, // Default false
})
```

`targetBlank` adds `target="_blank" rel="noreferrer"` to links, including links
inside lists and blockquotes and autolinks.

### GitHub Flavored Markdown

```ts
import { barkdown } from '@hil/barkdown/gfm'

const html = barkdown('- [x] Ship ~~Friday~~ Monday')
```

This keeps the CommonMark 0.31.2 baseline and adds the five extensions in the
[GFM 0.29-gfm specification](https://github.github.com/gfm/). It supports
tables, task lists with disabled checkboxes, strikethrough, extended autolinks
and filtering of disallowed raw HTML tags. GitHub-specific features such as
issue links and mentions are outside this scope.

Both entry points accept raw HTML and arbitrary link schemes. The GFM tag filter
covers only nine tag names. Sanitize the generated HTML before inserting content
from untrusted Markdown into a page.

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
All implementation code remains in `index.ts`. The build sets `__BARKDOWN_GFM__`
to a constant so the minifier can remove GFM code from the default entry.
Copying `index.ts` directly gives you CommonMark. To use GFM in a standalone
copy, set `const GFM = true` in that file.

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
pnpm test            # Build, then test both entry points and gzip budgets
pnpm test:common     # Watch CommonMark examples with the custom reporter
pnpm test:unit       # Watch public-API regression tests
pnpm typecheck
pnpm lint
pnpm build           # Both minified browser ESM builds and declarations
pnpm bench
pnpm bench:stress    # Adversarial inputs at 1,000, 4,000, and 16,000 repetitions
```

The tests cover all 652 CommonMark 0.31.2 examples and all 677 examples in
`gfm-test-suite` (0.29-gfm). All 28 extension examples use the published HTML.
Ten base examples have explicit expectations for the GFM build. Five apply the
tag filter, three link bare URLs or email addresses, and two follow CommonMark
0.31.2's updated HTML comment rules.

Regression tests additionally run all examples with CRLF and CR line endings and
cover reference precedence, entity decoding, literal tabs, Unicode boundaries,
HTML grammar, nested-link precedence, deep nesting, long whitespace runs, and
failed inline scans. Angle-bracket autolinks invalidate enclosing Markdown
links. GFM leaves bare addresses in link and image labels alone. Tests are
outside the shipped implementation.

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

## Releases

Start from a clean `main` synced with `origin/main`. Choose one version bump.
The command pushes directly to `main` and publishes to npm.

```sh
pnpm release patch   # 0.1.1 → 0.1.2
pnpm release minor   # 0.1.1 → 0.2.0
pnpm release major   # 0.1.1 → 1.0.0
```

The script checks for an existing tag, runs `pnpm check`, bumps `package.json`,
and pushes the version commit and annotated tag together. After a successful
push, it runs `pnpm pub` locally to publish publicly on npm with the `latest`
tag. Complete any npm authentication prompts in your terminal or browser.

In parallel, GitHub Actions verifies the tag against the package version and
reruns CI. Once the checks pass, it creates a GitHub release with generated
notes and the installable `.tgz` from `pnpm pack`.

If either step fails after the push, avoid running `pnpm release` again because
it would bump the version again.

- **npm** — Check whether the version is already on npm. If missing, run
  `pnpm pub` from the same release commit.
- **GitHub** — Inspect the tag run in Actions and retry the failed job for
  transient errors.
