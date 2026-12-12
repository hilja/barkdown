# Barkdown

A small but capable Markdown parser. Spiritual successor to
[Snarkdown](https://github.com/developit/snarkdown). At least that was my goal
in the beginning. Scope-creep is real and now it's fully CommonMark compliant,
but it's still relatively small, but def not 1kb like SnarkDown.

## Goals

- **Small Markdown parser with no deps:** 9.12 kB minified and gzipped
- **Full [CommonMark spec](https://spec.commonmark.org/) coverage**
- **Trusted Markdown in, trusted HTML out:** always sanitize your inputs (good
  light-weight sanitizer: [unsane](https://github.com/mpopv/unsane))
- **Single file:** copy it to your project and add features or remove things you
  don't need

## Features

- Passes the full CommonMark test suite
- Open links to black by setting `targetBlank` option. It add
  `target="_blank" rel="noreferrer"` attributes to links

## Usage

Not in npm yet, but soon.

```js
import { barkdown } from '@hil/barkdown'

const html = barkdown('Foo [bar](/bar)', {
  targetBlank: true, // Default false, open links to target _blank
})
```

## To do

- [ ] Make it pluggable
  - [ ] Tables
  - [ ] Task lists
  - [ ] Strike through
  - [ ] Definition lists
- [ ] Try to make it smaller
- [ ] Add an option to provide a proper html entity encoder

If you find any quirks or want some features please open an issue or drop a pr.

## Development

Use Node.js 26 and pnpm 11.1.1. Run `pnpm install --frozen-lockfile` to install
dependencies. CI runs `pnpm check` and `pnpm pack` on pull requests, pushes to
`main`, and version tags.

There are two sets of tests:

- `pnpm test:common` runs the CommonMark test suite, uses a custom reporter
- `pnpm test:unit` runs the in-source unit tests in `index.ts`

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
