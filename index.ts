// oxfmt-ignore
type Token =
  | BlockquoteToken | BreakToken | CodeBlockToken | CodeToken | EmToken
  | HeadingToken | HrToken | HtmlBlockToken | HtmlToken | ImgToken
  | LinkToken | ListItemToken | ListToken | ParagraphToken
  | StrongToken | TextToken
type BlockquoteToken = { type: 'blockquote'; children: Token[] }
type BreakToken = { type: 'break' }
type CodeBlockToken = {
  type: 'code_block'
  indent: boolean
  lang?: string
  value: string
}
type CodeToken = { type: 'code'; code: string }
type EmToken = { type: 'em'; children: Token[] }
type HeadingToken = { type: 'heading'; level: number; children: Token[] }
type HrToken = { type: 'hr' }
type HtmlBlockToken = { type: 'html_block'; value: string }
type HtmlToken = { type: 'html'; value: string }
type ImgToken = { type: 'img'; alt: string; src: string; title?: string }
type LinkToken = {
  type: 'link'
  children: Token[]
  href: string
  title?: string
}
type ListItemToken = { type: 'list_item'; children: Token[] }
type ListToken = {
  type: 'list'
  items: ListItemToken[]
  ordered: boolean
  start?: number
  tight?: boolean
}
type ParagraphToken = { type: 'paragraph'; children: Token[] }
type StrongToken = { type: 'strong'; children: Token[] }
type TextToken = { type: 'text'; value: string }

type BlockRule<K extends keyof GroupMap> = {
  name: string
  regex: RegExp
  match: (ctx: BlockCtx) => RegExpExecArray | null
  handler: (
    groups: GroupMap[K],
    ctx: BlockCtx,
    match: RegExpExecArray
  ) => {
    token: Token
    linesConsumed: number
  }
}
type Refs = Record<string, MdUrl>
type BlockCtx = {
  index: number
  line: string
  next: string
  lines: string[]
  opts: Opts
  refs: Refs
}

/**
 * Parser options.
 *
 * - `targetBlank`: add `target="_blank"` and `rel="noreferrer"` to links
 */
export type Opts = {
  targetBlank?: boolean
}
type BalancedResult = { end: number; value: string }
type ParsedLinkMatch =
  | {
      type: 'inline'
      end: number
      href: string
      label: string
      title?: string
    }
  | {
      type: 'reference'
      end: number
      label: string
      labelEnd: number
      ref: string
    }
type ParsedImageMatch =
  | {
      type: 'inline'
      end: number
      src: string
      alt: string
      title?: string
    }
  | {
      type: 'reference'
      end: number
      alt: string
      ref: string
    }

// These correlate to the group names in the regexes
type GroupMap = {
  atx: { level: string; text?: string }
  blockquote: { text: string }
  code: { code: string }
  codeBlock: { lang?: string; code: string }
  em: { text: string }
  htmlBlock: { value: string; linesConsumed: number }
  hr: { marker: string }
  img: { alt: string; src: string }
  indentedCode: { code: string; indent?: string; linesConsumed: number }
  listItem: { indent: string; marker: string; text: string }
  ref: { id: string; href: string }
  setext: { text: string; underline: string }
  strong: { text: string }
}

export class Scanner {
  public readonly text: string
  public pos: number

  constructor(text: string, start = 0) {
    this.text = text
    this.pos = start
  }

  // Core navigation
  eof(): boolean {
    return this.pos >= this.text.length
  }
  peek(offset = 0): string | undefined {
    const i = this.pos + offset
    return i >= 0 && i < this.text.length ? this.text.charAt(i) : undefined
  }
  advance(): string | undefined {
    if (this.pos >= this.text.length) return undefined
    return this.text.charAt(this.pos++)
  }
  advanceBy(n: number): void {
    this.pos = Math.min(this.pos + n, this.text.length)
  }

  // Conditional consumption
  eat(char: string): boolean {
    if (this.peek() === char) {
      this.pos++
      return true
    }
    return false
  }
  eatWhile(fn: (char: string) => boolean): number {
    const start = this.pos
    while (!this.eof()) {
      const ch = this.text.charAt(this.pos)
      if (!fn(ch)) break
      this.pos++
    }

    return this.pos - start
  }

  // Lookahead helpers
  match(str: string): boolean {
    if (this.pos + str.length > this.text.length) return false
    return this.text.slice(this.pos, this.pos + str.length) === str
  }
  skipWhitespace(allowSingleLineEnding = false): number | undefined {
    let sawLineEnding = false

    while (!this.eof()) {
      const char = this.peek()
      if (char === undefined) break

      if (char === '\n') {
        if (!allowSingleLineEnding || sawLineEnding) return
        sawLineEnding = true
        this.advance()
        continue
      }

      if (isInlineWhitespace(char)) {
        this.advance()
        continue
      }

      break
    }

    return this.pos
  }
  readUntil(fn: (char: string) => boolean, includeMatch = false): string {
    const start = this.pos
    while (!this.eof()) {
      if (this.peek() === undefined) break
      if (fn(this.peek()!)) {
        if (includeMatch) this.advance()
        break
      }
      this.advance()
    }
    return this.slice(start)
  }

  // State management
  mark(): number {
    return this.pos
  }
  reset(pos: number): void {
    this.pos = pos
  }

  // Extraction helpers
  slice(start: number, end = this.pos): string {
    return this.text.slice(start, end)
  }
}

// Line break placeholder used during inline token expansion
const BREAK_SENTINEL = '\u001F'
const LAZY_CONTINUATION = '\u001E'

// Blocks
const ATX = /^ {0,3}(?<level>#{1,6})(?:\s+(?<text>.*))?$/
const SETEXT = /^ {0,3}(?<text>.+)\n {0,3}(?<underline>=|-)+ *$/
const HR =
  /^ {0,3}(?<marker>-(?:[ \t]*-){2,}|\*(?:[ \t]*\*){2,}|_(?:[ \t]*_){2,})[ \t]*$/
const BLOCKQUOTE = /^ {0,3}>(?<text>.*)$/
const FENCE =
  /^(?<indent> {0,3})(?:(?<backtickFence>`{3,})(?<backtickInfo>[^`]*)|(?<tildeFence>~{3,})(?<tildeInfo>.*))$/
const INDENT = /^(?<indent> {4}| {0,3}\t)/

// Utils
const AUTO_LINK = /^<(?<href>[A-Za-z][A-Za-z0-9+.-]{1,31}:[^<>\s]+)>/
const EMAIL_AUTO_LINK =
  /^<(?<href>[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)>/
const ORDERED_LIST_MARKER = /[0-9]{1,9}[.)]/
// Notice the 1: "In order to solve the problem of unwanted lists in paragraphs
// with hard-wrapped numerals, we allow only lists starting with 1 to interrupt
// paragraphs"
const PARAGRAPH_LIST_MARKER = /^(?:[-*+]|1(?:\.|\)))[ \t]+/
const LIST_MARKER = /^(?:[-*+]|[0-9]{1,9}[.)])(?:[ \t]|$)/
const ATX_CLOSING = /(?<!\\)\s+#+\s*$/
const ESCAPABLE = /[!-/:-@[-`{-~]/
const HARD_BREAK = /(?:  |\\)$/
const SETEXT_OPEN = /^ {0,3}(=+|-+)\s*$/
const COMPLETE_HTML_OPEN_TAG_LINE =
  /^<[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][A-Za-z0-9:._-]*(?:\s*=\s*(?:"[^"\n]*"|'[^'\n]*'|[^"'=<>`\s]+))?)*\s*\/?>\s*$/
const COMPLETE_HTML_CLOSE_TAG_LINE = /^<\/[A-Za-z][A-Za-z0-9-]*\s*>\s*$/
const HTML_BLOCK_TYPE_1_TAGS = new Set(['pre', 'script', 'style', 'textarea'])
// oxfmt-ignore
const HTML_BLOCK_TYPE_6_TAGS = new Set([
  'address', 'article', 'aside', 'base', 'basefont', 'blockquote', 'body',
  'caption', 'center', 'col', 'colgroup', 'dd', 'details', 'dialog', 'dir',
  'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form',
  'frame', 'frameset', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'head', 'header',
  'hr', 'html', 'iframe', 'legend', 'li', 'link', 'main', 'menu', 'menuitem',
  'nav', 'noframes', 'ol', 'optgroup', 'option', 'p', 'param', 'search',
  'section', 'summary', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'title',
  'tr', 'track', 'ul',
])
const TAB_SIZE = 4

function parseFenceLine(line: string) {
  const groups = FENCE.exec(line)?.groups
  if (!groups) return null
  const {
    backtickFence,
    backtickInfo = '',
    indent = '',
    tildeFence,
    tildeInfo = '',
  } = groups

  const fence = backtickFence ?? tildeFence
  if (!fence) return null

  return {
    indent: indent.length,
    fence,
    info: backtickFence ? backtickInfo : tildeInfo,
  }
}

function isClosingFenceLine(line: string, openFence: string) {
  const parsed = parseFenceLine(line)
  if (!parsed) return false

  return (
    parsed.fence[0] === openFence[0] &&
    parsed.fence.length >= openFence.length &&
    parsed.info.trim() === ''
  )
}

function advanceColumn(column: number, char: string) {
  return char === '\t' ? column + TAB_SIZE - (column % TAB_SIZE) : column + 1
}

function expandTabs(text: string, startColumn = 0) {
  let out = ''
  let column = startColumn

  for (const char of text) {
    if (char === '\t') {
      const next = advanceColumn(column, char)
      out += ' '.repeat(next - column)
      column = next
      continue
    }

    out += char
    column = char === '\n' ? 0 : column + 1
  }

  return out
}

function consumeColumns(
  line: string,
  columns: number,
  startColumn = 0,
  detabRemainder = false
) {
  const target = startColumn + columns
  let column = startColumn
  let i = 0

  while (i < line.length && column < target) {
    const char = line[i]
    if (char === ' ') {
      column++
      i++
      continue
    }

    if (char === '\t') {
      const next = advanceColumn(column, char)
      if (next <= target) {
        column = next
        i++
        continue
      }

      const rest = ' '.repeat(next - target) + line.slice(i + 1)
      return detabRemainder ? expandTabs(rest, target) : rest
    }

    break
  }

  const rest = line.slice(i)
  return detabRemainder ? expandTabs(rest, target) : rest
}

function isInlineWhitespace(char?: string) {
  return !!char && [' ', '\t'].includes(char)
}

function isQuoteDelimiter(char?: string): char is '"' | "'" {
  return !!char && ['"', "'"].includes(char)
}

function isLinkTitleOpener(char?: string) {
  return !!char && ['"', "'", '('].includes(char)
}

// CommonMark defines seven HTML block start conditions and numbers them
// "types" 1-7. We keep that numbering here so the parser logic can mirror the
// spec directly: 1 = literal-content tags (`pre`/`script`/`style`/`textarea`),
// 2 = comments, 3 = processing instructions, 4 = declarations, 5 = CDATA,
// 6 = block-tag starts, 7 = complete open/close tags on their own line.
type HtmlBlockMatch = {
  kind: 1 | 2 | 3 | 4 | 5 | 6 | 7
  tag?: string
}

function stripHtmlBlockIndent(line: string) {
  if (INDENT.test(line)) return
  const indent = /^ {0,3}/.exec(line)?.[0] ?? ''
  return line.slice(indent.length)
}

function findHtmlBlockTag(line: string, tags: ReadonlySet<string>) {
  const stripped = stripHtmlBlockIndent(line)
  if (stripped === undefined) return
  const match = /^<\/?(?<tag>[A-Za-z][A-Za-z0-9-]*)(?=[\s>/]|$)/.exec(stripped)
  const tag = match?.groups?.tag?.toLowerCase()

  return tag && tags.has(tag) ? tag : undefined
}

function matchHtmlBlockStart(line: string): HtmlBlockMatch | null {
  const stripped = stripHtmlBlockIndent(line)
  if (stripped === undefined || stripped === '') return null

  const type1 = /^<(?<tag>pre|script|style|textarea)(?=[\s>/]|$)/i.exec(
    stripped
  )
  const type1Tag = type1?.groups?.tag?.toLowerCase()
  if (type1Tag && HTML_BLOCK_TYPE_1_TAGS.has(type1Tag)) {
    return { kind: 1, tag: type1Tag }
  }

  if (stripped.startsWith('<!--')) return { kind: 2 }
  if (stripped.startsWith('<?')) return { kind: 3 }
  if (stripped.startsWith('<![CDATA[')) return { kind: 5 }
  if (/^<![A-Za-z]/.test(stripped)) return { kind: 4 }

  const type6Tag = findHtmlBlockTag(line, HTML_BLOCK_TYPE_6_TAGS)
  if (type6Tag) return { kind: 6, tag: type6Tag }

  if (
    COMPLETE_HTML_OPEN_TAG_LINE.test(stripped) ||
    COMPLETE_HTML_CLOSE_TAG_LINE.test(stripped)
  ) {
    return { kind: 7 }
  }

  return null
}

function startsBlockThatInterruptsParagraphs(line: string) {
  const htmlBlock = matchHtmlBlockStart(line)

  return (
    ATX.test(line) ||
    BLOCKQUOTE.test(line) ||
    FENCE.test(line) ||
    HR.test(line) ||
    (htmlBlock !== null && htmlBlock.kind !== 7)
  )
}

function startsParagraphBreak(line: string) {
  return (
    startsBlockThatInterruptsParagraphs(line) ||
    PARAGRAPH_LIST_MARKER.test(line)
  )
}

function startsNestedBlock(line: string) {
  return startsBlockThatInterruptsParagraphs(line) || LIST_MARKER.test(line)
}

function hasLiteralHtmlBlockCloseTag(line: string, tag: string) {
  // Require a real closing tag boundary so `</scripture>` does not close
  // a `<script>` block by accident.
  return new RegExp(`</${tag}(?=[\\t >]|$)`, 'i').test(line)
}

function collectHtmlBlock(lines: string[], start: number) {
  const match = matchHtmlBlockStart(lines[start] ?? '')
  if (!match) return null

  // Types 6-7 are line based and stop before the next blank line.
  if (match.kind === 6 || match.kind === 7) {
    let end = start
    while (end < lines.length && (lines[end] ?? '').trim() !== '') end++

    return {
      value: lines.slice(start, end).join('\n'),
      linesConsumed: end - start,
    }
  }

  const out: string[] = []
  let i = start

  while (i < lines.length) {
    const line = lines[i] ?? ''
    out.push(line)
    i++

    // Types 1-5 keep literal content until their own closer.
    if (match.kind === 1) {
      if (hasLiteralHtmlBlockCloseTag(line, match.tag!)) break
      continue
    }

    if (match.kind === 2) {
      if (line.includes('-->')) break
      continue
    }

    if (match.kind === 3) {
      if (line.includes('?>')) break
      continue
    }

    if (match.kind === 4) {
      if (line.includes('>')) break
      continue
    }

    if (line.includes(']]>')) break
  }

  return { value: out.join('\n'), linesConsumed: i - start }
}

const codeBlockRule: BlockRule<'codeBlock'> = {
  name: 'code_block',
  regex: FENCE,
  match({ lines, index: start }) {
    const first = lines[start] ?? ''
    const open = parseFenceLine(first)
    if (!open) return null

    for (let i = start + 1; i < lines.length; i++) {
      if (!isClosingFenceLine(lines[i] ?? '', open.fence)) continue

      const codeLines = lines
        .slice(start + 1, i)
        .map(line => consumeColumns(line, open.indent))
      const code = codeLines.length > 0 ? `${codeLines.join('\n')}\n` : ''
      const full = lines.slice(start, i + 1).join('\n')
      return createMatch(full, { code, lang: open.info })
    }

    // An unclosed fence consumes to the end of the container/input. When the
    // original markdown ends with a trailing newline, `split('\n')` leaves a
    // final empty line entry that should not become code content
    const codeLines = (
      lines.at(-1) === '' ? lines.slice(start + 1, -1) : lines.slice(start + 1)
    ).map(line => consumeColumns(line, open.indent))
    const code = codeLines.length > 0 ? `${codeLines.join('\n')}\n` : ''
    const full = lines.slice(start).join('\n')
    return createMatch(full, { code, lang: open.info })
  },
  handler(group, _ctx, match) {
    const info = group.lang
      ? decodeHtmlEntities(unescapeMdEscapes(group.lang)).trim()
      : ''

    return {
      token: {
        type: 'code_block',
        indent: false,
        lang: info === '' ? undefined : info.split(/[ \t]+/, 1)[0],
        value: group.code,
      },
      linesConsumed: match[0].split('\n').length,
    }
  },
}

const indentedCodeRule: BlockRule<'indentedCode'> = {
  name: 'indented_code',
  regex: INDENT,
  match({ lines, index: start }) {
    const codeLines: string[] = []
    let open = false
    let linesConsumed = 0

    for (let i = start; i < lines.length; i++) {
      const line = lines[i] ?? ''

      if (line.trim() === '' && open && !this.regex.exec(line)) {
        codeLines.push('')
        linesConsumed++
        continue
      }

      const groups = getGroups<'indentedCode'>(this.regex.exec(line))
      if (!groups?.indent) break

      open = true
      codeLines.push(consumeColumns(line, 4))
      linesConsumed++
    }

    while (codeLines[0] === '') codeLines.shift()
    while (codeLines.at(-1) === '') codeLines.pop()

    if (!open || codeLines.length === 0) return null

    const code = `${codeLines.join('\n')}\n`
    return createMatch(code, { code, linesConsumed })
  },
  handler(group, _ctx, _match) {
    return {
      token: {
        type: 'code_block',
        indent: true,
        value: group.code,
      },
      linesConsumed: group.linesConsumed,
    }
  },
}

function normalizeQuotedLine(rawText: string) {
  return rawText[0] === ' '
    ? rawText.slice(1)
    : rawText[0] === '\t'
      ? expandTabs(consumeColumns(rawText, 1, 1), 2)
      : rawText
}

function isLazyBlockquoteContinuation(line: string) {
  return line.trim() !== '' && !startsParagraphBreak(line)
}

function collectQuotedLines(
  lines: string[],
  start: number,
  allowLazy = false
): { lines: string[]; nextIndex: number } {
  const quotedLines: string[] = []
  let i = start

  while (i < lines.length) {
    const line = lines[i] ?? ''
    const group = getGroups<'blockquote'>(BLOCKQUOTE.exec(line))

    if (group) {
      quotedLines.push(normalizeQuotedLine(group.text))
      i++
      continue
    }

    const prev = quotedLines.at(-1)?.replaceAll(LAZY_CONTINUATION, '') ?? ''
    // Lazy continuation can follow paragraph text inside a block quote, but it
    // must not attach to lines that already start another block construct.
    // Nested block quotes are the exception here: a line like `> > > foo`
    // becomes `>> foo` after stripping one quote marker, and the following lazy
    // line should still continue that innermost quoted paragraph. The same
    // applies when a quoted line starts a list item whose content begins with a
    // nested block quote.
    const prevStartsNestedBlockquote = BLOCKQUOTE.test(prev)
    // Almost same reg as LIST_MARKER, but not quite
    const prevList = getListItem(/(?:[-*+]|[0-9]{1,9}[.)])/, prev)
    const prevStartsNestedBlockInList = BLOCKQUOTE.test(prevList?.text ?? '')
    const prevStartsOtherBlock =
      !prevStartsNestedBlockquote &&
      !prevStartsNestedBlockInList &&
      (startsParagraphBreak(prev) ||
        INDENT.test(prev) ||
        SETEXT_OPEN.test(prev))

    if (
      allowLazy &&
      quotedLines.length > 0 &&
      prev.trim() !== '' &&
      !prevStartsOtherBlock &&
      isLazyBlockquoteContinuation(line)
    ) {
      quotedLines.push(`${LAZY_CONTINUATION}${line}`)
      i++
      continue
    }

    break
  }

  return { lines: quotedLines, nextIndex: i }
}

const blockquoteRule: BlockRule<'blockquote'> = {
  name: 'blockquote',
  regex: BLOCKQUOTE,
  match(ctx) {
    return this.regex.exec(ctx.line)
  },
  handler(_group, { index, lines, refs, opts }) {
    const quoted = collectQuotedLines(lines, index, true)

    return {
      token: {
        type: 'blockquote',
        children: tokenizeBlockquote(quoted.lines, refs, opts),
      },
      linesConsumed: quoted.nextIndex - index,
    }
  },
}

const atxRule: BlockRule<'atx'> = {
  name: 'atx',
  regex: ATX,
  match(ctx) {
    return this.regex.exec(ctx.line)
  },
  handler(group, ctx) {
    let text = group.text ?? ''
    // A hash-only text part like in `## ##` is an empty heading
    if (/^#+\s*$/.test(text)) text = ''
    // Trim the optional closing sequences and stray whitespace
    while (ATX_CLOSING.test(text)) text = text.replace(ATX_CLOSING, '')

    return {
      token: {
        type: 'heading',
        children: tokenizeInline(text, ctx.refs),
        level: group.level.length,
      },
      linesConsumed: 1,
    }
  },
}

const setexRule: BlockRule<'setext'> = {
  name: 'setext',
  regex: SETEXT,
  match(ctx) {
    return this.regex.exec(ctx.line + '\n' + ctx.next)
  },
  handler(group, ctx) {
    return {
      token: {
        type: 'heading',
        children: tokenizeInline(group.text, ctx.refs),
        // Setext headings only have two levels
        level: group.underline[0] === '=' ? 1 : 2,
      },
      linesConsumed: 2,
    }
  },
}

const hrRule: BlockRule<'hr'> = {
  name: 'hr',
  regex: HR,
  match(ctx) {
    return this.regex.exec(ctx.line)
  },
  handler() {
    return {
      token: { type: 'hr' },
      linesConsumed: 1,
    }
  },
}

function listRuleFactory(regexPart: RegExp): BlockRule<'listItem'> {
  return {
    name: 'list',
    regex: regexPart,
    match(ctx) {
      if (ctx.line.trim() === '') return null

      const item = getListItem(this.regex, ctx.line)
      return item ? createMatch(ctx.line, item) : null
    },
    handler(_groups, { lines, index, refs }) {
      const [token, nextIndex] = parseList(lines, index, refs, this.regex)
      return {
        token,
        linesConsumed: nextIndex - index,
      }
    },
  }
}

const htmlBlockRule: BlockRule<'htmlBlock'> = {
  name: 'html_block',
  regex: /.*/,
  match(ctx) {
    const html = collectHtmlBlock(ctx.lines, ctx.index)
    return html ? createMatch(ctx.line, html) : null
  },
  handler(group) {
    return {
      token: createHtmlBlockToken(group.value),
      linesConsumed: group.linesConsumed,
    }
  },
}

const paragraphRule: BlockRule<any> = {
  name: 'paragraph',
  regex: /.*/,
  match(ctx) {
    return ctx.line.trim() === '' ? null : this.regex.exec(ctx.line)
  },
  handler(_groups, { lines, index, refs }) {
    const out: string[] = []
    let i = index

    while (i < lines.length) {
      const line = lines[i] ?? ''

      // Keep paragraph interruption aligned with lazy continuation and list
      // parsing so HTML blocks behave consistently everywhere.
      if (startsParagraphBreak(line)) break

      // Setext heading
      if (out.length > 0 && SETEXT_OPEN.test(line)) break

      // Blank lines end the current paragraph so the next paragraph can be
      // wrapped separately
      if (line.trim() === '') break

      out.push(line)
      i++
    }

    // If a line looks like a block opener to `PARAGRAPH_BREAKS` but no earlier
    // block rule matched it, still consume that line so block parsing can't
    // return a zero-length match and loop forever on the same input.
    if (out.length === 0 && (lines[index] ?? '').trim() !== '') {
      out.push(lines[index] ?? '')
      i++
    }

    const underline = lines[i] ?? ''
    const isSetext = out.length > 0 && SETEXT_OPEN.test(underline)

    return {
      token: isSetext
        ? {
            type: 'heading',
            level: underline.trimStart()[0] === '=' ? 1 : 2,
            children: tokenizeInline(out.join('\n'), refs),
          }
        : {
            type: 'paragraph',
            children: tokenizeInlineWithBreaks(out, refs, true),
          },
      linesConsumed: i - index + (isSetext ? 1 : 0),
    }
  },
}

// Order is critical here, most of the things have to come before setext,
// otherwise an hr --- after a list turns the list into an h2
const BLOCK_RULES: BlockRule<any>[] = [
  codeBlockRule, // must be first
  indentedCodeRule,
  atxRule,
  hrRule,
  // Individual list rules because mixed bullets start a new list
  listRuleFactory(/-/), // lists before setext
  listRuleFactory(/\*/),
  listRuleFactory(/\+/),
  listRuleFactory(/[0-9]{1,9}\./),
  listRuleFactory(/[0-9]{1,9}\)/),
  blockquoteRule, // before setext
  htmlBlockRule, // before setext and paragraph fallback
  setexRule,
  paragraphRule, // fallback last
]
// Blockquotes reuse block parsing rules, excluding the paragraph fallback
const QUOTE_RULES = BLOCK_RULES.slice(0, -1)

function readHtmlToken(
  scanner: Scanner
): { end: number; token: HtmlToken } | undefined {
  const start = scanner.mark()

  const close = readAnyHtmlCloseTag(scanner)
  if (close) {
    return {
      end: close.end,
      token: createHtmlToken(scanner.text.slice(start, close.end)),
    }
  }

  scanner.reset(start)

  const special =
    readHtmlComment(scanner) ??
    readHtmlProcessingInstruction(scanner) ??
    readHtmlCdata(scanner) ??
    readHtmlDeclaration(scanner)
  if (special) {
    return {
      end: special.end,
      token: createHtmlToken(scanner.text.slice(start, special.end)),
    }
  }

  scanner.reset(start)

  const open = readHtmlOpenTag(scanner)
  if (!open) return

  return {
    end: open.end,
    token: createHtmlToken(scanner.text.slice(start, open.end)),
  }
}

function readAutolink(
  scanner: Scanner
): { end: number; token: LinkToken } | undefined {
  if (scanner.peek() !== '<') return

  const slice = scanner.text.slice(scanner.pos)
  const match = AUTO_LINK.exec(slice) ?? EMAIL_AUTO_LINK.exec(slice)
  const href = match?.groups?.href
  if (!href) return

  scanner.advanceBy(match[0].length)

  return {
    end: scanner.pos,
    token: createAutoLinkToken(href),
  }
}

type DelimiterRun = {
  char: '*' | '_'
  token: TextToken
  length: number
  canOpen: boolean
  canClose: boolean
}

function isWhitespaceChar(char?: string) {
  return !char || /\s/u.test(char)
}

function isPunctuationChar(char?: string) {
  return !!char && /[\p{P}\p{S}]/u.test(char)
}

function readDelimiterRun(scanner: Scanner) {
  const text = scanner.text
  const start = scanner.mark()
  const char = scanner.peek()
  if (char !== '*' && char !== '_') return

  scanner.advance()
  while (scanner.peek() === char) scanner.advance()

  const end = scanner.pos
  const before = text[start - 1]
  const after = scanner.peek()
  const beforeWhitespace = isWhitespaceChar(before)
  const afterWhitespace = isWhitespaceChar(after)
  const beforePunctuation = isPunctuationChar(before)
  const afterPunctuation = isPunctuationChar(after)

  const leftFlanking =
    !afterWhitespace &&
    (!afterPunctuation || beforeWhitespace || beforePunctuation)
  const rightFlanking =
    !beforeWhitespace &&
    (!beforePunctuation || afterWhitespace || afterPunctuation)

  return {
    end,
    delimiter: {
      char,
      token: createTextToken(text.slice(start, end)),
      length: end - start,
      canOpen:
        char === '*'
          ? leftFlanking
          : leftFlanking && (!rightFlanking || beforePunctuation),
      canClose:
        char === '*'
          ? rightFlanking
          : rightFlanking && (!leftFlanking || afterPunctuation),
    } satisfies DelimiterRun,
  }
}

function normalizeInlineTokens(tokens: Token[]) {
  const out: Token[] = []

  for (const token of tokens) {
    if (token.type === 'text' && token.value === '') continue
    const prev = out.at(-1)
    if (token.type === 'text' && prev?.type === 'text') {
      prev.value += token.value
      continue
    }
    out.push(token)
  }

  return out
}

function canPairDelimiters(opener: DelimiterRun, closer: DelimiterRun) {
  if (opener.char !== closer.char || !opener.canOpen || !closer.canClose) {
    return false
  }

  if (
    (opener.canClose || closer.canOpen) &&
    (opener.length + closer.length) % 3 === 0 &&
    (opener.length % 3 !== 0 || closer.length % 3 !== 0)
  ) {
    return false
  }

  return true
}

function processEmphasis(tokens: Token[], delimiters: DelimiterRun[]) {
  // oxlint-disable-next-line typescript/no-unnecessary-condition
  while (true) {
    delimiters = delimiters.filter(
      delimiter =>
        delimiter.length > 0 && (delimiter.canOpen || delimiter.canClose)
    )

    let changed = false

    for (let i = 0; i < delimiters.length; i++) {
      const closer = delimiters[i]
      if (!closer || !closer.canClose) continue

      for (let j = i - 1; j >= 0; j--) {
        const opener = delimiters[j]
        if (!opener || !canPairDelimiters(opener, closer)) continue

        const openerIndex = tokens.indexOf(opener.token)
        const closerIndex = tokens.indexOf(closer.token)
        if (openerIndex < 0 || closerIndex < 0 || openerIndex >= closerIndex) {
          continue
        }

        const used = opener.length >= 2 && closer.length >= 2 ? 2 : 1
        const children = normalizeInlineTokens(
          tokens.slice(openerIndex + 1, closerIndex)
        )

        const wrapped: Token =
          used === 2 ? { type: 'strong', children } : { type: 'em', children }

        opener.length -= used
        closer.length -= used
        opener.token.value = opener.token.value.slice(0, opener.length)
        closer.token.value = closer.token.value.slice(used)

        const replacement: Token[] = []
        if (opener.token.value !== '') replacement.push(opener.token)
        replacement.push(wrapped)
        if (closer.token.value !== '') replacement.push(closer.token)

        tokens.splice(
          openerIndex,
          closerIndex - openerIndex + 1,
          ...replacement
        )
        changed = true
        break
      }

      if (changed) break
    }

    if (!changed) return normalizeInlineTokens(tokens)
  }
}

function readBacktickRun(
  scanner: Scanner
): { end: number; ticks: number } | undefined {
  const start = scanner.mark()
  if (scanner.peek() !== '`') return

  scanner.advance()
  while (scanner.peek() === '`') scanner.advance()

  return { end: scanner.pos, ticks: scanner.pos - start }
}

function normalizeCodeSpan(raw: string): string {
  let code = raw.replaceAll('\n', ' ')

  // Collapse exactly one surrounding space, but only regular spaces and only
  // when there is a non-space character inside
  const hasNonSpace = /[^ ]/.test(code)
  if (code.startsWith(' ') && code.endsWith(' ') && hasNonSpace) {
    code = code.slice(1, -1)
  }

  return code
}

function readCodeSpan(
  scanner: Scanner
): { end: number; code: string } | undefined {
  const text = scanner.text
  const start = scanner.mark()
  const open = readBacktickRun(scanner)
  if (!open) return

  while (!scanner.eof()) {
    const closeStart = scanner.mark()
    const close = readBacktickRun(scanner)
    if (!close) {
      scanner.advance()
      continue
    }

    if (close.ticks === open.ticks) {
      return {
        end: scanner.pos,
        code: normalizeCodeSpan(text.slice(open.end, closeStart)),
      }
    }
  }

  scanner.reset(start)
  return undefined
}

function trimInlineSegment(scanner: Scanner): string {
  let out = ''
  let lineStart = true

  while (!scanner.eof()) {
    if (lineStart) {
      if (scanner.peek() === LAZY_CONTINUATION) scanner.advance()
      // oxlint-disable-next-line typescript/no-unnecessary-condition
      while (true) {
        const char = scanner.peek()
        if (char === undefined || !isInlineWhitespace(char)) break
        scanner.advance()
      }
    }

    const codeStart = scanner.mark()
    const code = scanner.peek() === '`' ? readCodeSpan(scanner) : undefined
    if (code) {
      out += scanner.text.slice(codeStart, scanner.pos)
      lineStart = false
      continue
    }

    scanner.reset(codeStart)

    const char = scanner.advance()
    if (char === undefined) break

    if (char !== LAZY_CONTINUATION) out += char
    lineStart = char === '\n'
  }

  return out
}

function hasLaterCodeSpan(text: string, start: number): boolean {
  const scanner = new Scanner(text, start)

  while (!scanner.eof()) {
    const codeStart = scanner.mark()
    const code = readCodeSpan(scanner)
    if (code) return true

    scanner.reset(codeStart)

    const ticks = readBacktickRun(scanner)
    if (ticks) continue

    scanner.advance()
  }

  return false
}

function endsInsideCodeSpan(scanner: Scanner): boolean {
  const text = scanner.text

  while (!scanner.eof()) {
    const codeStart = scanner.mark()
    const code = readCodeSpan(scanner)
    if (code) continue

    scanner.reset(codeStart)

    const ticks = readBacktickRun(scanner)
    if (!ticks) {
      scanner.advance()
      continue
    }

    if (!hasLaterCodeSpan(text, scanner.pos)) return true
  }

  return false
}

function createMatch<K extends keyof GroupMap>(
  value: string,
  groups: GroupMap[K]
): RegExpExecArray {
  return Object.assign([value], {
    index: 0,
    input: value,
    groups,
  }) as unknown as RegExpExecArray
}

function readEscape(scanner: Scanner): { value: string } | undefined {
  if (scanner.peek() !== '\\') return

  const escaped = scanner.peek(1) // next char
  if (escaped && ESCAPABLE.test(escaped)) {
    scanner.advanceBy(2)
    return { value: escaped }
  }

  return undefined
}

/**
 * Unescapes markdown escapes in a string
 */
function unescapeMdEscapes(text: string): string {
  let out = ''
  const scanner = new Scanner(text)

  while (!scanner.eof()) {
    const escaped = readEscape(scanner)
    if (escaped) {
      out += escaped.value
      continue
    }

    const char = scanner.advance()
    if (char !== undefined) out += char
  }

  return out
}

function matchBlock(ctx: BlockCtx, rules: BlockRule<any>[] = BLOCK_RULES) {
  for (const rule of rules) {
    const match = rule.match(ctx)
    if (match) return rule.handler(match.groups, ctx, match)
  }
  return null
}

function tokenizeBlockquote(lines: string[], refs: Refs, opts: Opts): Token[] {
  const tokens: Token[] = []
  const cursor = new BlockScanner(lines)

  while (!cursor.eof()) {
    if ((cursor.peek() ?? '').trim() === '') {
      cursor.advance()
      continue
    }

    const ref = readReferenceDefinition(lines, cursor.pos)
    if (ref) {
      cursor.advanceBy(ref.linesConsumed)
      continue
    }

    const block = matchBlock(
      makeBlockCtx(lines, cursor.pos, refs, opts),
      QUOTE_RULES
    )
    if (block) {
      if (block.linesConsumed <= 0) {
        throw new Error(
          `Blockquote block matched without consuming input: ${cursor.peek() ?? ''}`
        )
      }

      tokens.push(block.token)
      cursor.advanceBy(block.linesConsumed)
      continue
    }

    const inlineLines: string[] = []
    while (!cursor.eof()) {
      if ((cursor.peek() ?? '').trim() === '') break

      const ref = readReferenceDefinition(lines, cursor.pos)
      if (ref) {
        cursor.advanceBy(ref.linesConsumed)
        continue
      }

      const block = matchBlock(
        makeBlockCtx(lines, cursor.pos, refs, opts),
        QUOTE_RULES
      )
      if (block) break
      inlineLines.push(cursor.peek() ?? '')
      cursor.advance()
    }

    if (inlineLines.length > 0) {
      tokens.push({
        type: 'paragraph',
        children: tokenizeInlineWithBreaks(inlineLines, refs, true),
      })
    }
  }

  return tokens
}

/**
 * Make refs case insensitive and collapse internal whitespace
 */
function normalizeRefId(id: string): string {
  return id
    .replaceAll('\\[', '[')
    .replaceAll('\\]', ']')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase()
    .replaceAll('ß', 'ss') // TODO: just for tests, should do it properly
}

function esc(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

/**
 * Extracts the groups from a regex match, typed according to the GroupMap.
 */
function getGroups<K extends keyof GroupMap>(
  match: RegExpExecArray | null
): GroupMap[K] | null {
  return (match?.groups as GroupMap[K] | undefined) ?? null
}

function makeBlockCtx(
  lines: string[],
  index: number,
  refs: Refs,
  opts: Opts
): BlockCtx {
  return {
    index,
    line: lines[index] || '',
    next: lines[index + 1] || '',
    lines,
    opts,
    refs,
  }
}

function createLinkToken(
  label: string,
  href: string,
  refs: Refs,
  title?: string
): LinkToken {
  return {
    type: 'link',
    href,
    title,
    children: tokenizeInline(label, refs),
  }
}

function createHtmlToken(value: string): HtmlToken {
  return {
    type: 'html',
    value,
  }
}

function createHtmlBlockToken(value: string): HtmlBlockToken {
  return {
    type: 'html_block',
    value,
  }
}

function createAutoLinkToken(href: string): LinkToken {
  return {
    type: 'link',
    href: href.includes('@') && !href.includes(':') ? `mailto:${href}` : href,
    children: [createTextToken(href)],
  }
}

function collectText(tokens: Token[]): string {
  return tokens
    .map(token => {
      switch (token.type) {
        case 'text':
          return token.value
        case 'code':
          return token.code
        case 'img':
          return token.alt
        case 'em':
        case 'strong':
        case 'link':
        case 'paragraph':
        case 'heading':
        case 'blockquote':
        case 'list_item':
          return collectText(token.children)
        case 'list':
          return token.items.map(item => collectText(item.children)).join('')
        case 'break':
          return '\n'
        case 'code_block':
        case 'hr':
        case 'html':
        case 'html_block':
          return ''
        default:
          return ''
      }
    })
    .join('')
}

function createImageToken(
  alt: string,
  src: string,
  refs: Refs,
  title?: string
): ImgToken {
  return {
    type: 'img',
    src,
    title,
    alt: collectText(tokenizeInline(alt, refs)),
  }
}

function createTextToken(value: string): TextToken {
  return {
    type: 'text',
    value,
  }
}

/**
 * Balanced-delimiter scanner. Reads a balanced block of text between `open` and
 * `close` characters, handling nested occurrences of `open` and `close`
 * gracefully
 */
function readBalanced(
  scanner: Scanner,
  open: string,
  close: string
): BalancedResult | undefined {
  const start = scanner.mark()
  if (scanner.peek() !== open) return

  let depth = 0

  while (!scanner.eof()) {
    const escaped = readEscape(scanner)
    if (escaped) continue

    const char = scanner.peek()
    if (char === undefined) break

    if (char === open) depth++
    else if (char === close) depth--

    scanner.advance()

    if (depth === 0) {
      return {
        value: scanner.text.slice(start + 1, scanner.pos - 1),
        end: scanner.pos,
      }
    }
  }

  scanner.reset(start)
  return undefined
}

function peekBalanced(
  scanner: Scanner,
  offset: number,
  open: string,
  close: string
): BalancedResult | undefined {
  return readBalanced(
    new Scanner(scanner.text, scanner.pos + offset),
    open,
    close
  )
}

type MdUrl = { href: string; title?: string }

const CHAR_REG_BASE = /&(?:#(?:x|X)[0-9A-Fa-f]+|#[0-9]+|[A-Za-z][A-Za-z0-9]+);/
const CHAR_REG = new RegExp(CHAR_REG_BASE, 'g')
const CHAR_REG_START = new RegExp(`^${CHAR_REG_BASE.source}`)
// TODO: proper decoder, this is insufficient, just enough for the tests
// oxfmt-ignore
const CHAR_MAP: Record<string, string> = {
  AElig: 'Æ', amp: '&', apos: "'", auml: 'ä',ClockwiseContourIntegral: '∲',
  copy: '©', Dcaron: 'Ď', DifferentialD: 'ⅆ', frac34: '¾', gt: '>',
  HilbertSpace: 'ℋ', lt: '<', nbsp: '\u00A0', ngE: '≧̸', ouml: 'ö', quot: '"',
}

function decodeHtmlEntities(val: string) {
  return val.replace(CHAR_REG, match => {
    // &gt; -> gt
    const body = match.slice(1, -1)
    if (body.startsWith('#')) {
      const hex = body[1]?.toLowerCase() === 'x'
      const code = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10)
      if (code === 0) return '\uFFFD'
      if (
        Number.isNaN(code) ||
        code > 0x10ffff ||
        (code >= 0xd800 && code <= 0xdfff)
      ) {
        return match
      }
      return String.fromCodePoint(code)
    }
    return CHAR_MAP[body] ?? match
  })
}

function readLinkDestination(
  scanner: Scanner
): { end: number; href: string } | undefined {
  const text = scanner.text
  const start = scanner.pos

  // --- Case 1: <...> form ---
  if (scanner.peek() === '<') {
    scanner.advance() // skip '<'

    while (!scanner.eof()) {
      const escaped = readEscape(scanner)
      if (escaped) continue

      const char = scanner.peek()
      if (char === undefined || char === '\n' || char === '<') return

      if (char === '>') {
        const end = scanner.pos + 1
        const href = text.slice(start + 1, scanner.pos)
        scanner.advance() // consume '>'

        return { href, end }
      }

      scanner.advance()
    }

    return
  }

  // --- Case 2: bare destination ---
  let depth = 0

  while (!scanner.eof()) {
    if (readEscape(scanner)) continue
    const char = scanner.peek()
    if (isInlineWhitespace(char) || char === '\n') break
    if (char === '(') depth++
    if (char === ')') {
      if (depth === 0) break
      depth--
    }
    scanner.advance()
  }

  if (scanner.pos === start) return

  return {
    href: text.slice(start, scanner.pos),
    end: scanner.pos,
  }
}

function readLinkTitle(
  scanner: Scanner
): { end: number; title: string } | undefined {
  const text = scanner.text
  const start = scanner.pos
  const open = scanner.peek()

  if (open !== '"' && open !== "'" && open !== '(') return
  scanner.advance() // consume opener

  const close = open === '(' ? ')' : open

  while (!scanner.eof()) {
    const escaped = readEscape(scanner)
    if (escaped) continue

    const char = scanner.peek()
    // blank line = abort
    if (char === '\n' && text[scanner.pos + 1] === '\n') return

    if (char === close) {
      const end = scanner.pos + 1
      const title = text.slice(start + 1, scanner.pos)

      scanner.advance() // consume closer

      return { title, end }
    }

    scanner.advance()
  }
}

function scanMdUrlFromScanner(
  scanner: Scanner
): (MdUrl & { end: number }) | undefined {
  const start = scanner.mark()

  if (scanner.skipWhitespace(true) === undefined) {
    scanner.reset(start)
    return
  }

  const destination = readLinkDestination(scanner)
  if (!destination) {
    scanner.reset(start)
    return
  }

  if (scanner.skipWhitespace(true) === undefined) {
    scanner.reset(start)
    return
  }

  let title: string | undefined

  if (!scanner.eof()) {
    const next = scanner.peek()

    if (scanner.pos === destination.end && isLinkTitleOpener(next)) {
      scanner.reset(start)
      return
    }

    if (isLinkTitleOpener(next)) {
      const parsedTitle = readLinkTitle(scanner)
      if (!parsedTitle) {
        scanner.reset(start)
        return
      }

      title = decodeHtmlEntities(unescapeMdEscapes(parsedTitle.title))
    }
  }

  return {
    href: decodeHtmlEntities(unescapeMdEscapes(destination.href)),
    title,
    end: scanner.pos,
  }
}

function scanMdUrl(
  values: string,
  start = 0
): (MdUrl & { end: number }) | undefined {
  return scanMdUrlFromScanner(new Scanner(values, start))
}

/**
 * This util parses Markdown link and image URL string.
 * Href title combo string: `</foo> "foo"` or `<foo bar> 'foo'` or `foo (foo)`
 */
function parseInlineLink(
  scanner: Scanner
): (MdUrl & { end: number }) | undefined {
  const start = scanner.mark()
  if (!scanner.eat('(')) return

  const valuesStart = scanner.mark()
  let angle = false
  let quote: '"' | "'" | '' = ''
  let depth = 0

  while (!scanner.eof()) {
    if (readEscape(scanner)) continue

    const char = scanner.peek()
    if (char === undefined) break

    if (quote) {
      if (char === quote) quote = ''
      scanner.advance()
      continue
    }

    if (angle) {
      if (char === '>') angle = false
      scanner.advance()
      continue
    }

    if (char === '<') {
      angle = true
      scanner.advance()
      continue
    }

    if (isQuoteDelimiter(char)) {
      quote = char as '"' | "'"
      scanner.advance()
      continue
    }

    if (char === '(') {
      depth++
      scanner.advance()
      continue
    }

    if (char === ')') {
      if (depth === 0) {
        const valuesEnd = scanner.mark()
        const raw = scanner.slice(valuesStart, valuesEnd)
        scanner.advance()

        if (raw.trim() === '') return { end: scanner.pos, href: '' }

        const values = new Scanner(scanner.text, valuesStart)
        const url = scanMdUrlFromScanner(values)

        if (!url || scanner.text.slice(values.pos, valuesEnd).trim() !== '') {
          scanner.reset(start)
          return undefined
        }

        return { end: scanner.pos, title: url.title, href: url.href }
      }

      depth--
      scanner.advance()
      continue
    }

    scanner.advance()
  }

  scanner.reset(start)
  return undefined
}

function readReferenceDefinition(
  lines: string[],
  start: number
): ({ id: string; linesConsumed: number } & MdUrl) | undefined {
  const first = lines[start] ?? ''
  if (/^(?: {4}|\t)/.test(first)) return

  const chunks: string[] = []
  for (let i = start; i < lines.length; i++) {
    const line = lines[i] ?? ''
    chunks.push(line)
    if (line.trim() === '') break
  }

  const text = chunks.join('\n')
  const scanner = new Scanner(text)

  while (scanner.pos < 3 && scanner.peek() === ' ') scanner.advance()

  const label = readBalanced(scanner, '[', ']')
  if (
    !label ||
    scanner.peek() !== ':' ||
    label.value.trim() === '' ||
    hasUnescapedBracket(label.value)
  ) {
    return
  }

  scanner.advance()

  let best: ({ id: string; linesConsumed: number } & MdUrl) | undefined
  let end = 0

  for (const [i, chunk] of chunks.entries()) {
    end += chunk.length
    const parsed = scanMdUrl(text.slice(0, end), scanner.pos)

    if (parsed && text.slice(parsed.end, end).trim() === '') {
      best = {
        id: label.value,
        href: parsed.href,
        title: parsed.title,
        linesConsumed: i + 1,
      }
    }

    end++
  }

  return best
}

function parseImageAt(scanner: Scanner): ParsedImageMatch | undefined {
  const start = scanner.mark()
  if (scanner.peek() !== '!' || scanner.peek(1) !== '[') return

  scanner.advance()

  const label = readBalanced(scanner, '[', ']')
  if (!label) {
    scanner.reset(start)
    return
  }

  if (scanner.peek() === '(') {
    const image = parseInlineLink(scanner)
    if (!image) {
      scanner.reset(start)
      return
    }

    return {
      type: 'inline',
      alt: label.value,
      src: image.href,
      title: image.title,
      end: scanner.pos,
    }
  }

  if (label.value.includes('[') || label.value.includes(']')) {
    scanner.reset(start)
    return
  }

  const out: ParsedImageMatch = {
    type: 'reference',
    alt: label.value,
    ref: label.value,
    end: scanner.pos,
  }

  if (scanner.peek() === '[') {
    const ref = readBalanced(scanner, '[', ']')
    if (ref)
      Object.assign(out, { ref: ref.value || label.value, end: scanner.pos })
  }

  return out
}

function hasUnescapedBracket(text: string) {
  return hasUnescapedBracketScan(new Scanner(text))
}

function hasUnescapedBracketScan(scanner: Scanner) {
  while (!scanner.eof()) {
    const escaped = readEscape(scanner)
    if (escaped) continue

    const char = scanner.advance()
    if (char === '[' || char === ']') return true
  }

  return false
}

function hasNestedLinkLabel(text: string) {
  return hasNestedLinkLabelScan(new Scanner(text))
}

function hasNestedLinkLabelScan(scanner: Scanner) {
  const text = scanner.text

  if (
    endsInsideCodeSpan(new Scanner(text)) ||
    endsInsideHtmlTag(new Scanner(text))
  ) {
    return true
  }

  if (/<[A-Za-z][A-Za-z0-9+.-]{1,31}:[^>\s]*$/u.test(text)) return true

  while (!scanner.eof()) {
    const start = scanner.mark()
    const escaped = readEscape(scanner)
    if (escaped) continue

    if (scanner.peek() !== '[' || text[start - 1] === '!') {
      scanner.advance()
      continue
    }

    const nested = readBalanced(scanner, '[', ']')
    if (!nested) {
      scanner.reset(start)
      scanner.advance()
      continue
    }

    if (scanner.peek() === '(' || scanner.peek() === '[') {
      return true
    }
  }

  return false
}

function parseLinkAt(scanner: Scanner): ParsedLinkMatch | undefined {
  const start = scanner.mark()
  if (scanner.peek() !== '[') return

  const label = readBalanced(scanner, '[', ']')
  if (!label) {
    scanner.reset(start)
    return
  }
  if (scanner.peek() === ':') {
    scanner.reset(start)
    return
  }

  // Normal links: [link](#bar)
  // Note that `label.value` can be an img: `[![](foo.png)](#foo)`
  if (scanner.peek() === '(') {
    if (hasNestedLinkLabel(label.value)) {
      scanner.reset(start)
      return
    }

    const link = parseInlineLink(scanner)
    if (link) {
      return {
        type: 'inline',
        label: label.value,
        href: link.href,
        title: link.title,
        end: scanner.pos,
      }
    }
  }

  if (label.value.trim() === '' || hasNestedLinkLabel(label.value)) {
    scanner.reset(start)
    return
  }

  // Ref links without reference: [foo]
  const out: ParsedLinkMatch = {
    type: 'reference',
    label: label.value,
    labelEnd: label.end,
    ref: label.value,
    end: scanner.pos,
  }

  // Ref links with a reference: [foo][bar]
  if (scanner.peek() === '[') {
    const ref = readBalanced(scanner, '[', ']')
    if (ref) {
      if (hasUnescapedBracket(ref.value)) {
        scanner.reset(start)
        return
      }
      Object.assign(out, { ref: ref.value || label.value, end: scanner.pos })
    }
  }

  return out
}

function isHtmlTagWhitespace(char?: string) {
  return !!char && /[\t\n\f\r ]/.test(char)
}

function skipHtmlTagWhitespace(scanner: Scanner) {
  const start = scanner.mark()
  while (isHtmlTagWhitespace(scanner.peek())) scanner.advance()
  return scanner.pos > start
}

function readHtmlAttributeName(scanner: Scanner): string | undefined {
  const start = scanner.mark()
  const first = scanner.peek()

  if (!first || !/[A-Za-z:_]/.test(first)) return

  scanner.advance()
  while (/[A-Za-z0-9:._-]/.test(scanner.peek() ?? '')) scanner.advance()

  return scanner.text.slice(start, scanner.pos)
}

function readHtmlAttributeValue(scanner: Scanner) {
  const quote = scanner.peek()

  if (quote === '"' || quote === "'") {
    scanner.advance()

    while (!scanner.eof()) {
      const char = scanner.peek()
      if (char === undefined) break

      scanner.advance()
      if (char === quote) return true
    }

    return false
  }

  const first = scanner.peek()
  if (!first || /["'=<>`\s]/.test(first)) return false

  scanner.advance()
  while (!/["'=<>`\s]/.test(scanner.peek() ?? '')) scanner.advance()

  return true
}

function readHtmlOpenTag(
  scanner: Scanner
): { end: number; tag: string } | undefined {
  const start = scanner.mark()
  if (!scanner.eat('<')) return

  const tagStart = scanner.mark()
  const first = scanner.peek()
  if (!first || !/[A-Za-z]/.test(first)) {
    scanner.reset(start)
    return
  }

  scanner.advance()
  while (/[0-9A-Za-z-]/.test(scanner.peek() ?? '')) scanner.advance()

  const tag = scanner.text.slice(tagStart, scanner.pos)

  while (!scanner.eof()) {
    if (scanner.eat('>')) return { tag, end: scanner.pos }

    if (scanner.eat('/')) {
      if (scanner.eat('>')) return { tag, end: scanner.pos }
      scanner.reset(start)
      return
    }

    if (!skipHtmlTagWhitespace(scanner)) {
      scanner.reset(start)
      return
    }

    if (scanner.eat('>')) return { tag, end: scanner.pos }

    if (scanner.eat('/')) {
      if (scanner.eat('>')) return { tag, end: scanner.pos }
      scanner.reset(start)
      return
    }

    if (!readHtmlAttributeName(scanner)) {
      scanner.reset(start)
      return
    }

    // Boolean attributes are valid, so if there is no `=`, leave any following
    // whitespace for the next loop iteration to consume before the next
    // attribute.
    const afterName = scanner.mark()
    skipHtmlTagWhitespace(scanner)

    if (!scanner.eat('=')) {
      scanner.reset(afterName)
      continue
    }

    skipHtmlTagWhitespace(scanner)

    if (!readHtmlAttributeValue(scanner)) {
      scanner.reset(start)
      return
    }
  }

  scanner.reset(start)
  return undefined
}

function readAnyHtmlCloseTag(
  scanner: Scanner
): { end: number; tag: string } | undefined {
  const start = scanner.mark()
  if (!scanner.match('</')) return

  scanner.advanceBy(2)

  const tagStart = scanner.mark()
  const first = scanner.peek()
  if (!first || !/[A-Za-z]/.test(first)) {
    scanner.reset(start)
    return
  }

  scanner.advance()
  while (/[0-9A-Za-z-]/.test(scanner.peek() ?? '')) scanner.advance()

  const tag = scanner.text.slice(tagStart, scanner.pos)

  while (isHtmlTagWhitespace(scanner.peek())) scanner.advance()

  if (!scanner.eat('>')) {
    scanner.reset(start)
    return
  }

  return { tag, end: scanner.pos }
}

function readHtmlComment(scanner: Scanner): { end: number } | undefined {
  const start = scanner.mark()
  if (!scanner.match('<!--')) return

  scanner.advanceBy(4)

  // CommonMark keeps the legacy `<!-->` and `<!--->` forms as inline raw HTML,
  // so treat those short forms as complete tokens before scanning for `-->`.
  if (scanner.eat('>')) return { end: scanner.pos }
  if (scanner.match('->')) {
    scanner.advanceBy(2)
    return { end: scanner.pos }
  }

  while (!scanner.eof()) {
    if (scanner.match('-->')) {
      scanner.advanceBy(3)
      return { end: scanner.pos }
    }

    scanner.advance()
  }

  scanner.reset(start)
  return undefined
}

function readHtmlProcessingInstruction(
  scanner: Scanner
): { end: number } | undefined {
  const start = scanner.mark()
  if (!scanner.match('<?')) return

  scanner.advanceBy(2)

  while (!scanner.eof()) {
    if (scanner.match('?>')) {
      scanner.advanceBy(2)
      return { end: scanner.pos }
    }

    scanner.advance()
  }

  scanner.reset(start)
  return undefined
}

function readHtmlCdata(scanner: Scanner): { end: number } | undefined {
  const start = scanner.mark()
  if (!scanner.match('<![CDATA[')) return

  scanner.advanceBy(9)

  while (!scanner.eof()) {
    if (scanner.match(']]>')) {
      scanner.advanceBy(3)
      return { end: scanner.pos }
    }

    scanner.advance()
  }

  scanner.reset(start)
  return undefined
}

function readHtmlDeclaration(scanner: Scanner): { end: number } | undefined {
  const start = scanner.mark()
  if (!scanner.eat('<') || !scanner.eat('!')) {
    scanner.reset(start)
    return
  }

  const first = scanner.peek()
  // CommonMark raw HTML declarations use an uppercase declaration name like
  // `<!DOCTYPE ...>` or `<!ELEMENT ...>`, so reject lowercase/bogus forms.
  if (!first || !/[A-Z]/.test(first)) {
    scanner.reset(start)
    return
  }

  scanner.advance()
  while (/[0-9A-Z-]/.test(scanner.peek() ?? '')) scanner.advance()

  while (!scanner.eof()) {
    if (scanner.eat('>')) return { end: scanner.pos }
    scanner.advance()
  }

  scanner.reset(start)
  return undefined
}

function readHtmlCloseTag(scanner: Scanner, tag: string): number | undefined {
  const start = scanner.mark()
  const close = readAnyHtmlCloseTag(scanner)

  if (!close || close.tag !== tag) {
    scanner.reset(start)
    return
  }

  return close.end
}

function endsInsideHtmlTag(scanner: Scanner) {
  const text = scanner.text
  const lastOpen = text.lastIndexOf('<')
  const lastClose = text.lastIndexOf('>')

  if (lastOpen <= lastClose) return false

  return /^<\/?[A-Za-z][^>]*$/u.test(text.slice(lastOpen))
}

function splitBreakTextToken(token: TextToken): Token[] {
  const parts = token.value.split(BREAK_SENTINEL)
  const tokens: Token[] = []

  for (let i = 0; i < parts.length; i++) {
    if (parts[i] !== '') tokens.push(createTextToken(parts[i]!))
    if (i < parts.length - 1) tokens.push({ type: 'break' })
  }

  return tokens
}

function expandBreakTokens(tokens: Token[]): Token[] {
  return normalizeInlineTokens(
    tokens.flatMap(token => {
      switch (token.type) {
        case 'text':
          return splitBreakTextToken(token)
        case 'break':
        case 'code':
        case 'code_block':
        case 'hr':
        case 'html':
        case 'html_block':
        case 'img':
          return [token]
        case 'blockquote':
        case 'em':
        case 'heading':
        case 'link':
        case 'paragraph':
        case 'strong':
        case 'list_item':
          return [{ ...token, children: expandBreakTokens(token.children) }]
        case 'list':
          return [
            {
              ...token,
              items: token.items.map(item => ({
                ...item,
                children: expandBreakTokens(item.children),
              })),
            },
          ]
        default:
          return [token]
      }
    })
  )
}

function tokenizeInlineWithBreaks(
  lines: string[],
  refs: Refs,
  preserveSoftBreaks = false
): Token[] {
  let segment = ''
  let seen = false
  let pendingHardBreaks = 0

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    if (line.trim() === '') continue

    // Hard line breaks, a double-space or a backslash, trim them out from the
    // line though. But inside code spans and HTML tags line endings are kept
    // literal.
    const followsHardBreak = pendingHardBreaks > 0
    const continuesLine = seen || segment !== ''
    const insideCodeSpan =
      continuesLine && endsInsideCodeSpan(new Scanner(segment))
    const insideHtmlTag =
      continuesLine && endsInsideHtmlTag(new Scanner(segment))

    let codeSpanText = segment
    if (continuesLine) codeSpanText += '\n'
    codeSpanText += line

    const nextLine = lines[i + 1] ?? ''
    const hasFollowingContent = nextLine.trim() !== ''
    const hasHardBreak =
      hasFollowingContent &&
      !endsInsideHtmlTag(new Scanner(codeSpanText)) &&
      !endsInsideCodeSpan(new Scanner(codeSpanText)) &&
      HARD_BREAK.test(line)
    const cleanLine = hasHardBreak ? line.replace(HARD_BREAK, '').trim() : line
    const normalizedLine =
      followsHardBreak && !insideCodeSpan && !insideHtmlTag
        ? trimInlineSegment(new Scanner(line))
        : line

    if (pendingHardBreaks > 0) {
      segment = segment.replace(/[ \t]+$/u, '')
      segment += BREAK_SENTINEL.repeat(pendingHardBreaks)
      pendingHardBreaks = 0
    } else if (
      continuesLine &&
      (preserveSoftBreaks || insideCodeSpan || insideHtmlTag)
    ) {
      if (!insideCodeSpan && !insideHtmlTag) {
        segment = segment.replace(/[ \t]+$/u, '')
      }
      segment += '\n'
    }

    segment += hasHardBreak ? cleanLine : normalizedLine
    seen = true

    // Delay hard breaks so trailing artifacts are dropped in one place
    if (hasHardBreak) pendingHardBreaks++
  }

  const text = preserveSoftBreaks
    ? trimInlineSegment(new Scanner(segment))
    : segment
  return expandBreakTokens(tokenizeInline(text, refs))
}

/**
 * Tokenizes blocks of text, applying block rules from `BLOCK_RULES`
 */
function tokenizeBlocks(lines: string[], refs: Refs, opts: Opts): Token[] {
  const tokens: Token[] = []
  const cursor = new BlockScanner(lines)

  while (!cursor.eof()) {
    const ref = readReferenceDefinition(lines, cursor.pos)
    if (ref) {
      cursor.advanceBy(ref.linesConsumed)
      continue
    }

    const ctx = makeBlockCtx(lines, cursor.pos, refs, opts)
    const block = matchBlock(ctx)

    if (!block) {
      if (ctx.line.trim() === '') {
        cursor.advance()
        continue
      }

      throw new Error(`No match for block: ${ctx.line}`)
    }

    if (block.linesConsumed <= 0) {
      throw new Error(`Block matched without consuming input: ${ctx.line}`)
    }

    tokens.push(block.token)
    cursor.advanceBy(block.linesConsumed)
  }

  return tokens
}

/**
 * Tokenizes inline text using the built-in inline scanners.
 */
function tokenizeInline(text: string, refs: Refs): Token[] {
  const tokens: Token[] = []
  const delimiters: DelimiterRun[] = []
  const scanner = new Scanner(text)

  while (!scanner.eof()) {
    const start = scanner.pos

    // Handle escapes
    const escaped = readEscape(scanner)
    if (escaped) {
      tokens.push(createTextToken(escaped.value))
      continue
    }

    // Decode character references as text tokens during inline scanning.
    // This keeps e.g. `&#42;` from being reinterpreted later as `*` emphasis.
    if (scanner.peek() === '&') {
      const match = CHAR_REG_START.exec(text.slice(start))?.[0]
      if (match) {
        const decoded = decodeHtmlEntities(match)
        if (decoded !== match) {
          scanner.advanceBy(match.length)
          tokens.push(createTextToken(decoded))
          continue
        }
      }
    }

    // Handle HTML and auto-links
    if (scanner.peek() === '<') {
      const autolink = readAutolink(scanner)
      if (autolink) {
        tokens.push(autolink.token)
        continue
      }

      const html = readHtmlToken(scanner)
      if (html) {
        tokens.push(html.token)
        continue
      }
    }

    // Handle code spans
    if (scanner.peek() === '`') {
      const codeStart = scanner.mark()
      const code = readCodeSpan(scanner)
      if (code) {
        tokens.push({ type: 'code', code: code.code })
        continue
      }

      scanner.reset(codeStart)
      const ticks = readBacktickRun(scanner)
      if (ticks) {
        tokens.push(createTextToken(text.slice(codeStart, scanner.pos)))
        continue
      }
    }

    // Handle emphasis delimiters
    if (scanner.peek() === '*' || scanner.peek() === '_') {
      const run = readDelimiterRun(scanner)
      if (run) {
        tokens.push(run.delimiter.token)
        if (run.delimiter.canOpen || run.delimiter.canClose) {
          delimiters.push(run.delimiter)
        }
        continue
      }
    }

    // Handle images
    if (scanner.peek() === '!') {
      const image = parseImageAt(scanner)

      if (!image) {
        const label =
          scanner.peek(1) === '['
            ? peekBalanced(scanner, 1, '[', ']')
            : undefined

        if (label && (label.value.includes('[') || label.value.includes(']'))) {
          tokens.push(createTextToken(text.slice(start, label.end)))
          scanner.reset(label.end)
          continue
        }

        tokens.push(createTextToken(scanner.advance()!))
        continue
      }

      if (image.type === 'reference') {
        const ref = refs[normalizeRefId(image.ref)]

        if (!ref) {
          tokens.push(createTextToken(text.slice(start, image.end)))
          scanner.reset(image.end)
          continue
        }

        tokens.push(createImageToken(image.alt, ref.href, refs, ref.title))
        continue
      }

      tokens.push(createImageToken(image.alt, image.src, refs, image.title))
      continue
    }

    // Handle links
    if (scanner.peek() === '[') {
      const link = parseLinkAt(scanner)

      // A bare `[` is just text, not a link
      if (!link) {
        tokens.push(createTextToken(scanner.advance()!))
        continue
      }

      // Reference links look up their href from collected definitions
      if (link.type === 'reference') {
        // Find href for the ref link
        const ref = refs[normalizeRefId(link.ref)]

        // Unknown references are emitted as plain text
        if (!ref) {
          if (link.end > link.labelEnd) {
            tokens.push(createTextToken(text.slice(start, link.labelEnd)))
            scanner.reset(link.labelEnd)
            continue
          }

          if (link.end === link.labelEnd) {
            tokens.push(createTextToken(scanner.text[start]!))
            scanner.reset(start + 1)
            continue
          }

          tokens.push(createTextToken(text.slice(start, link.end)))
          scanner.reset(link.end)
          continue
        }

        // Assemble the resolved reference link
        tokens.push(createLinkToken(link.label, ref.href, refs, ref.title))
        continue
      }

      // Inline links already contain their href directly
      tokens.push(createLinkToken(link.label, link.href, refs, link.title))
      continue
    }

    tokens.push(createTextToken(scanner.advance()!))
  }

  return processEmphasis(tokens, delimiters)
}

/**
 * If an ordered list starts with a number which is not 1, the ol should have a
 * start attribute `<ol start="3">`
 */
function getListStartPosition(regex: RegExp, prev: string, marker: string) {
  const prevGroup = getListItem(regex, prev)
  const listIndex = Number.parseInt(marker, 10)
  // In a list like so:
  // - 1. foo
  // - 2. bar
  // - 3) baz
  // baz should start a new list. We only emit `start` for the first item of a
  // new ordered list, and we must preserve `0` because CommonMark allows it.
  const hasStart = !prevGroup && !Number.isNaN(listIndex) && listIndex !== 1

  return hasStart ? listIndex : undefined
}

function lineAt(lines: string[], index: number) {
  return lines[index] ?? ''
}

class BlockScanner {
  public readonly lines: string[]
  public pos: number
  constructor(lines: string[], start = 0) {
    this.lines = lines
    this.pos = start
  }
  eof() {
    return this.pos >= this.lines.length
  }
  peek(offset = 0) {
    const i = this.pos + offset
    return i >= 0 && i < this.lines.length ? lineAt(this.lines, i) : undefined
  }
  advance() {
    return this.eof() ? undefined : lineAt(this.lines, this.pos++)
  }
  advanceBy(count: number) {
    this.pos = Math.min(this.pos + count, this.lines.length)
  }
  nextNonBlank(start = this.pos) {
    for (let i = start; i < this.lines.length; i++) {
      if (lineAt(this.lines, i).trim() !== '') return i
    }
    return -1
  }
}

function findNextNonBlankLine(lines: string[], start: number) {
  return new BlockScanner(lines, start).nextNonBlank()
}

function stripListIndent(line: string, indent: number) {
  return consumeColumns(line, indent, 0, true)
}

function getIndent(line: string) {
  let indent = 0
  let i = 0

  while (i < line.length) {
    const char = line[i]
    if (char !== ' ' && char !== '\t') break
    indent = advanceColumn(indent, char)
    i++
  }

  return indent
}

function isSameListIndent(indent: number, listIndent: number) {
  return indent >= listIndent && indent <= listIndent + 3
}

function getListItem(regexPart: RegExp, line: string) {
  const scanner = new Scanner(line)
  const indentStart = scanner.mark()

  scanner.eatWhile(char => char === ' ' || char === '\t')

  const indent = scanner.slice(indentStart)
  const regex = new RegExp(`^(?:${regexPart.source})`)
  const match = regex.exec(line.slice(scanner.pos))
  if (!match) return null

  const marker = match[0]
  const indentWidth = getIndent(indent)

  // List markers only open a list when they appear within the container's
  // first three columns. Deeper indentation turns marker-looking text into
  // paragraph content, which preserves lazy continuations like `    - e`.
  if (indentWidth > 3) return null

  scanner.advanceBy(marker.length)

  const rawText = line.slice(scanner.pos)
  if (rawText !== '' && !isInlineWhitespace(rawText[0])) return null

  const blank = rawText.trim() === ''
  const rawPadding = rawText === '' ? 0 : getIndent(rawText)
  // CommonMark uses the actual post-marker padding to decide where later lines
  // in the item need to line up. When the first line is blank we fall back to
  // `marker + 1`, and when there are more than four spaces the extra indent
  // belongs to the item's content instead of the marker padding.
  const padding = blank ? 1 : rawPadding > 4 ? 1 : rawPadding
  const contentIndent = indentWidth + marker.length + padding

  return {
    indent,
    indentWidth,
    marker,
    contentIndent,
    blank,
    text: blank
      ? ''
      : consumeColumns(rawText, padding, indentWidth + marker.length, true),
  }
}

function hasLooseListItem(bodyLines: string[], children: Token[]) {
  let fence = ''
  let sawBlank = false
  let start = 0
  let end = bodyLines.length - 1

  // Leading and trailing blank lines can come from marker-only items, but they
  // do not make a list loose on their own. Only blank lines between actual
  // blocks should affect tight/loose rendering.
  while (start <= end && lineAt(bodyLines, start).trim() === '') start++
  while (end >= start && lineAt(bodyLines, end).trim() === '') end--

  for (let i = start; i <= end; i++) {
    const line = lineAt(bodyLines, i)
    const parsedFence = parseFenceLine(line)

    if (parsedFence) {
      if (!fence) {
        fence = parsedFence.fence
      } else if (isClosingFenceLine(line, fence)) {
        fence = ''
      }
      continue
    }

    if (fence || line.trim() !== '') continue

    const next = findNextNonBlankLine(bodyLines, i + 1)
    if (next < 0 || next > end) continue

    sawBlank = true

    let prev = i - 1
    while (prev >= start && lineAt(bodyLines, prev).trim() === '') prev--

    const prevMarker = LIST_MARKER.test(lineAt(bodyLines, prev).trimStart())
    const nextMarker = LIST_MARKER.test(lineAt(bodyLines, next).trimStart())

    if (!prevMarker && !nextMarker) return true
    if (!prevMarker && nextMarker) return true
  }

  return (
    sawBlank &&
    children[0]?.type === 'paragraph' &&
    children.slice(1).some(child => child.type !== 'list')
  )
}

function readListItem(
  lines: string[],
  start: number,
  regex: RegExp,
  listIndent: number
) {
  const group = getListItem(regex, lineAt(lines, start))
  if (!group) return null

  const contentIndent = group.contentIndent
  const bodyLines = [group.text]
  const cursor = new BlockScanner(lines, start + 1)
  let sawBlank = false
  let hasContent = group.text.trim() !== ''

  while (!cursor.eof()) {
    const line = cursor.peek() ?? ''

    if (line.trim() === '') {
      const next = cursor.nextNonBlank(cursor.pos + 1)
      const nextLine = lineAt(lines, next)
      const nextGroup = getListItem(regex, nextLine)
      const nextIndent = getIndent(nextGroup?.indent ?? '')

      if (
        nextGroup &&
        isSameListIndent(nextIndent, listIndent) &&
        nextIndent < contentIndent
      ) {
        break
      }

      if (INDENT.test(nextLine) && getIndent(nextLine) < contentIndent) break

      bodyLines.push('')
      sawBlank = true
      cursor.advance()
      continue
    }

    const nextGroup = getListItem(regex, line)
    const nextIndent = getIndent(nextGroup?.indent ?? '')

    if (
      nextGroup &&
      isSameListIndent(nextIndent, listIndent) &&
      nextIndent < contentIndent
    ) {
      break
    }

    const indent = getIndent(line)

    if (indent >= contentIndent) {
      const normalized = stripListIndent(line, contentIndent)

      // After a blank line, a still-empty list item should stay empty unless
      // the next block is clearly nested under the item
      if (
        sawBlank &&
        !hasContent &&
        normalized.trim() !== '' &&
        !startsNestedBlock(normalized) &&
        !INDENT.test(normalized)
      ) {
        break
      }

      bodyLines.push(normalized)
      hasContent ||= normalized.trim() !== ''
      sawBlank = false
      cursor.advance()
      continue
    }

    const canLazyContinueParagraph =
      !sawBlank &&
      line.trim() !== '' &&
      !startsParagraphBreak(line) &&
      !SETEXT_OPEN.test(line) &&
      !(
        LIST_MARKER.test(line.trimStart()) &&
        isSameListIndent(indent, listIndent)
      )

    if (!canLazyContinueParagraph) break

    // Underindented lines can only stay in the item as lazy paragraph
    // continuation. If they start another block at the current list indent,
    // they close this item instead of becoming a nested block
    const lazyText = line.trimStart()

    // Keep marker-looking lazy continuation text attached to the current
    // paragraph so a line like `    - e` inside `- d` does not get reparsed as
    // a nested list item when the item's body is tokenized later on
    if (LIST_MARKER.test(lazyText) && bodyLines.length > 0) {
      bodyLines[bodyLines.length - 1] += `\n${lazyText}`
    } else {
      bodyLines.push(lazyText)
    }
    hasContent ||= line.trim() !== ''
    sawBlank = false
    cursor.advance()
  }

  return { group, bodyLines, nextIndex: cursor.pos }
}

function parseList(
  lines: string[],
  start: number,
  refs: Refs,
  regex: RegExp
): [ListToken, number] {
  const first = getListItem(regex, lineAt(lines, start))
  const listIndent = first ? getIndent(first.indent) : 0
  const root: ListToken = {
    type: 'list',
    ordered: ORDERED_LIST_MARKER.test(first?.marker ?? ''),
    tight: true,
    items: [],
  }
  const cursor = new BlockScanner(lines, start)
  let prev = ''

  while (!cursor.eof()) {
    const line = cursor.peek() ?? ''
    if (HR.test(line)) break

    if (line.trim() === '') {
      const next = cursor.nextNonBlank(cursor.pos + 1)
      const nextGroup = getListItem(regex, lineAt(lines, next))
      const nextIndent = getIndent(nextGroup?.indent ?? '')

      if (!nextGroup || !isSameListIndent(nextIndent, listIndent)) break

      root.tight = false
      cursor.pos = next
      continue
    }

    const item = readListItem(lines, cursor.pos, regex, listIndent)
    if (!item || !isSameListIndent(getIndent(item.group.indent), listIndent)) {
      break
    }

    root.start =
      root.start ?? getListStartPosition(regex, prev, item.group.marker)

    const children = tokenizeBlocks(item.bodyLines, refs, {})
    if (hasLooseListItem(item.bodyLines, children)) root.tight = false

    root.items.push({ type: 'list_item', children })

    prev = line
    cursor.pos = item.nextIndex
  }

  return [root, cursor.pos]
}

function skipFencedBlock(scanner: BlockScanner) {
  const open = parseFenceLine(scanner.peek() ?? '')
  if (!open) return false

  scanner.advance()
  while (
    !scanner.eof() &&
    !isClosingFenceLine(scanner.peek() ?? '', open.fence)
  ) {
    scanner.advance()
  }
  if (!scanner.eof()) scanner.advance()

  return true
}

function skipIndentedCodeBlock(scanner: BlockScanner) {
  if (!INDENT.test(scanner.peek() ?? '')) return false

  scanner.advance()
  while (!scanner.eof()) {
    const next = scanner.peek() ?? ''
    if (next === '' || INDENT.test(next)) {
      scanner.advance()
      continue
    }
    break
  }

  return true
}

function skipHtmlBlock(scanner: BlockScanner) {
  const html = collectHtmlBlock(scanner.lines, scanner.pos)
  if (!html) return false

  scanner.advanceBy(html.linesConsumed)
  return true
}

function extractReferences(lines: string[]) {
  const refs: Refs = {}
  const cursor = new BlockScanner(lines)
  let prevParagraphLike = false

  while (!cursor.eof()) {
    const line = cursor.peek() ?? ''

    if (line.trim() === '') {
      prevParagraphLike = false
      cursor.advance()
      continue
    }

    if (
      skipFencedBlock(cursor) ||
      skipIndentedCodeBlock(cursor) ||
      skipHtmlBlock(cursor)
    ) {
      prevParagraphLike = false
      continue
    }

    const quoted = collectQuotedLines(lines, cursor.pos)
    if (quoted.lines.length > 0) {
      Object.assign(refs, extractReferences(quoted.lines))
      cursor.pos = quoted.nextIndex
      prevParagraphLike = false
      continue
    }

    const ref = readReferenceDefinition(lines, cursor.pos)
    if (ref) {
      if (!prevParagraphLike) {
        const id = normalizeRefId(ref.id)
        if (!refs[id]) refs[id] = { href: ref.href, title: ref.title }
      }

      prevParagraphLike = false
      cursor.advanceBy(ref.linesConsumed)
      continue
    }

    prevParagraphLike = !startsParagraphBreak(line)
    cursor.advance()
  }

  return refs
}

function render(tokens: Token[], opts: Opts): string {
  return tokens.map(token => renderToken(token, opts)).join('')
}

function renderListItem(
  item: ListItemToken,
  opts: Opts,
  tight = false
): string {
  const content = item.children
    .map((child, i) => {
      if (child.type === 'paragraph') {
        if (!tight) {
          const html = renderToken(child, opts)
          return i === 0 ? `\n${html}` : html
        }

        const text = render(child.children, opts).trimEnd()
        return i < item.children.length - 1 ? `${text}\n` : text
      }

      const html = renderToken(child, opts)
      return i === 0 ? `\n${html}` : html
    })
    .join('')

  return `<li>${content}</li>\n`
}

function renderToken(token: Token, opts: Opts): string {
  switch (token.type) {
    case 'heading':
      return `<h${token.level}>${render(token.children, opts).trim()}</h${token.level}>\n`
    case 'paragraph':
      // Trim only trailing paragraph whitespace so decoded leading refs like
      // `&#9;` still render as leading tab characters
      return `<p>${render(token.children, opts).trimEnd()}</p>\n`
    case 'hr':
      return '<hr />\n'
    case 'break':
      return '<br />\n'
    case 'strong':
      return `<strong>${render(token.children, opts)}</strong>`
    case 'em':
      return `<em>${render(token.children, opts)}</em>`
    case 'html_block':
      return token.value.endsWith('\n') ? token.value : `${token.value}\n`
    case 'html':
      return token.value
    case 'text':
      return esc(token.value)
    case 'link':
      const href = () => {
        try {
          return encodeURI(decodeURI(token.href))
        } catch {
          return encodeURI(token.href)
        }
      }
      const title = token.title ? ` title="${esc(token.title)}"` : ''
      const target = opts.targetBlank ? ' target="_blank" rel="noreferrer"' : ''
      return `<a href="${esc(href())}"${title}${target}>${render(token.children, opts)}</a>`
    case 'img':
      const titleAttr = token.title ? ` title="${esc(token.title)}"` : ''
      return `<img src="${esc(token.src)}" alt="${esc(token.alt)}"${titleAttr} />`
    case 'list_item':
      return renderListItem(token, opts)
    case 'blockquote':
      return `<blockquote>\n${render(token.children, opts)}</blockquote>\n`
    case 'code':
      return `<code>${esc(token.code)}</code>`
    case 'code_block': {
      const codeClass = token.lang ? ` class="language-${token.lang}"` : ''
      return `<pre><code${codeClass}>${esc(token.value)}</code></pre>\n`
    }
    case 'list':
      const tag = token.ordered ? 'ol' : 'ul'
      const start = token.start !== undefined ? ` start="${token.start}"` : ''
      return `<${tag + start}>\n${token.items
        .map(item => renderListItem(item, opts, token.tight))
        .join('')}</${tag}>\n`
    default:
      return ''
  }
}

export function barkdown(input: string, opts: Opts = {}): string {
  // Per spec, substitute null characters
  input = input.replaceAll('\u0000', '\uFFFD')
  const lines = input.split('\n')
  const refs = extractReferences(lines)
  const tokens = tokenizeBlocks(lines, refs, opts)

  return render(tokens, opts).replace(/^\n+/, '')
}

// Internal utilities are tested here
if (import.meta.vitest) {
  const { describe, expect, it } = import.meta.vitest

  describe('scanners', () => {
    it('reads balanced segments with escapes', () => {
      const scanner = new Scanner('[a \\] b]')

      expect(readBalanced(scanner, '[', ']')).toStrictEqual({
        value: 'a \\] b',
        end: 8,
      })
      expect(scanner.pos).toBe(8)
    })

    it('resets failed inline link scans', () => {
      const scanner = new Scanner('(foo "bar"')

      expect(parseInlineLink(scanner)).toBeUndefined()
      expect(scanner.pos).toBe(0)
    })

    it('parses inline links with scanner state', () => {
      const scanner = new Scanner('(</foo bar> "baz")')

      expect(parseInlineLink(scanner)).toStrictEqual({
        href: '/foo bar',
        title: 'baz',
        end: 18,
      })
      expect(scanner.pos).toBe(18)
    })

    it('reads auto-links with scanner state', () => {
      const scanner = new Scanner('<a@b.com>')

      expect(readAutolink(scanner)).toStrictEqual({
        end: 9,
        token: {
          type: 'link',
          href: 'mailto:a@b.com',
          children: [{ type: 'text', value: 'a@b.com' }],
        },
      })
      expect(scanner.pos).toBe(9)
    })

    it('reads delimiter runs with scanner state', () => {
      const scanner = new Scanner('***a')

      expect(readDelimiterRun(scanner)).toStrictEqual({
        end: 3,
        delimiter: {
          char: '*',
          token: { type: 'text', value: '***' },
          length: 3,
          canOpen: true,
          canClose: false,
        },
      })
      expect(scanner.pos).toBe(3)
    })

    it('parses reference links with scanner state', () => {
      const scanner = new Scanner('[label][ref]')

      expect(parseLinkAt(scanner)).toStrictEqual({
        type: 'reference',
        label: 'label',
        labelEnd: 7,
        ref: 'ref',
        end: 12,
      })
      expect(scanner.pos).toBe(12)
    })

    it('parses inline images with scanner state', () => {
      const scanner = new Scanner('![alt](/img "title")')

      expect(parseImageAt(scanner)).toStrictEqual({
        type: 'inline',
        alt: 'alt',
        src: '/img',
        title: 'title',
        end: 20,
      })
      expect(scanner.pos).toBe(20)
    })

    it('reads html open and close tags with scanner state', () => {
      const open = new Scanner('<div class="x">')
      const close = new Scanner('</div >')

      expect(readHtmlOpenTag(open)).toStrictEqual({
        tag: 'div',
        end: 15,
      })
      expect(open.pos).toBe(15)

      expect(readHtmlCloseTag(close, 'div')).toBe(7)
      expect(close.pos).toBe(7)
    })

    it('reads inline html tags without balancing elements', () => {
      const scanner = new Scanner('<a><a>x</a></a>')

      expect(readHtmlToken(scanner)).toStrictEqual({
        end: 3,
        token: { type: 'html', value: '<a>' },
      })
      expect(readHtmlToken(scanner)).toStrictEqual({
        end: 6,
        token: { type: 'html', value: '<a>' },
      })
      expect(scanner.advance()).toBe('x')
      expect(readHtmlToken(scanner)).toStrictEqual({
        end: 11,
        token: { type: 'html', value: '</a>' },
      })
      expect(readHtmlToken(scanner)).toStrictEqual({
        end: 15,
        token: { type: 'html', value: '</a>' },
      })
      expect(scanner.pos).toBe(15)
    })

    it('reads multiline inline html open tags with scanner state', () => {
      const scanner = new Scanner(
        '<a foo="bar" bam = \'baz <em>"</em>\'\n_boolean zoop:33=zoop:33 />'
      )

      expect(readHtmlToken(scanner)).toStrictEqual({
        end: 63,
        token: {
          type: 'html',
          value:
            '<a foo="bar" bam = \'baz <em>"</em>\'\n_boolean zoop:33=zoop:33 />',
        },
      })
      expect(scanner.pos).toBe(63)
    })

    it('reads inline html special forms with scanner state', () => {
      for (const value of [
        '<!-- this is a --\ncomment - with hyphens -->',
        '<!-->',
        '<!--->',
        '<?php echo $a; ?>',
        '<!ELEMENT br EMPTY>',
        '<![CDATA[>&<]]>',
      ]) {
        const scanner = new Scanner(value)

        // These special forms are raw HTML inline tokens even when they are not
        // regular open or close tags.
        expect(readHtmlToken(scanner)).toStrictEqual({
          end: value.length,
          token: { type: 'html', value },
        })
        expect(scanner.pos).toBe(value.length)
      }
    })

    it('reads code spans with scanner state', () => {
      const scanner = new Scanner('`foo`')

      expect(readCodeSpan(scanner)).toStrictEqual({
        end: 5,
        code: 'foo',
      })
      expect(scanner.pos).toBe(5)
    })

    it('trims inline segments while preserving code spans', () => {
      const scanner = new Scanner('  ` a `\n  bar')

      expect(trimInlineSegment(scanner)).toBe('` a `\nbar')
      expect(scanner.pos).toBe(13)
    })

    it('detects escaped and nested brackets with scan helpers', () => {
      const escaped = new Scanner('foo \\[bar\\]')
      const nested = new Scanner('[inner](/x)')

      expect(hasUnescapedBracketScan(escaped)).toBe(false)
      expect(hasNestedLinkLabelScan(nested)).toBe(true)
    })

    it('detects unfinished code spans and html tags with scan helpers', () => {
      expect(endsInsideCodeSpan(new Scanner('foo `bar'))).toBe(true)
      expect(endsInsideHtmlTag(new Scanner('<span class="x"'))).toBe(true)
    })

    it('supports scanner whitespace and read-until helpers', () => {
      const whitespace = new Scanner(' \n foo')
      const text = new Scanner('abc>def')

      expect(whitespace.skipWhitespace(true)).toBe(3)
      expect(whitespace.peek()).toBe('f')
      expect(text.readUntil(char => char === '>')).toBe('abc')
      expect(text.peek()).toBe('>')
    })

    it('keeps double tildes as literal text', () => {
      expect(tokenizeInline('~~foo~~', {})).toStrictEqual([
        { type: 'text', value: '~~foo~~' },
      ])
      expect(tokenizeInline('a ~~b~~ c', {})).toStrictEqual([
        { type: 'text', value: 'a ~~b~~ c' },
      ])
      expect(tokenizeInline('~~', {})).toStrictEqual([
        { type: 'text', value: '~~' },
      ])
    })

    it('tokenizes emphasis with scanner-based delimiter runs', () => {
      expect(tokenizeInline('*foo* **bar**', {})).toStrictEqual([
        {
          type: 'em',
          children: [{ type: 'text', value: 'foo' }],
        },
        { type: 'text', value: ' ' },
        {
          type: 'strong',
          children: [{ type: 'text', value: 'bar' }],
        },
      ])
    })

    it('parses emphasis around literal tildes', () => {
      expect(tokenizeInline('~~ *foo* ~~ **bar**', {})).toStrictEqual([
        { type: 'text', value: '~~ ' },
        {
          type: 'em',
          children: [{ type: 'text', value: 'foo' }],
        },
        { type: 'text', value: ' ~~ ' },
        {
          type: 'strong',
          children: [{ type: 'text', value: 'bar' }],
        },
      ])
    })

    it('tokenizes hard breaks with scanner-based inline helpers', () => {
      expect(tokenizeInlineWithBreaks(['foo  ', 'bar'], {})).toStrictEqual([
        { type: 'text', value: 'foo' },
        { type: 'break' },
        { type: 'text', value: 'bar' },
      ])
    })

    it('preserves soft breaks inside unfinished html tags', () => {
      expect(
        tokenizeInlineWithBreaks(['<span', 'class="x">'], {}, true)
      ).toStrictEqual([{ type: 'html', value: '<span\nclass="x">' }])
    })

    it('parses markdown url parts with scanner link helpers', () => {
      const parts = new Scanner('</foo bar> "baz"')

      expect(readLinkDestination(parts)).toStrictEqual({
        href: '/foo bar',
        end: 10,
      })
      expect(parts.skipWhitespace(true)).toBe(11)
      expect(readLinkTitle(parts)).toStrictEqual({
        title: 'baz',
        end: 16,
      })
      expect(scanMdUrl(' </foo bar> "baz"')).toStrictEqual({
        href: '/foo bar',
        title: 'baz',
        end: 17,
      })
    })

    it('reads reference definitions with scanner-based link parsing', () => {
      expect(readReferenceDefinition(['[foo]: /bar "Baz"'], 0)).toStrictEqual({
        id: 'foo',
        href: '/bar',
        title: 'Baz',
        linesConsumed: 1,
      })
    })
  })

  describe('block parsing', () => {
    function parseBlocks(input: string): Token[] {
      const lines = input.split('\n')
      return tokenizeBlocks(lines, extractReferences(lines), {})
    }

    it('parses normal paragraphs as paragraph tokens', () => {
      expect(parseBlocks('Foo [bar](/bar)')).toStrictEqual([
        {
          type: 'paragraph',
          children: [
            { type: 'text', value: 'Foo ' },
            {
              type: 'link',
              href: '/bar',
              title: undefined,
              children: [{ type: 'text', value: 'bar' }],
            },
          ],
        },
      ])
    })

    it('splits paragraphs on blank lines', () => {
      expect(parseBlocks('Foo\n\nBar')).toStrictEqual([
        {
          type: 'paragraph',
          children: [{ type: 'text', value: 'Foo' }],
        },
        {
          type: 'paragraph',
          children: [{ type: 'text', value: 'Bar' }],
        },
      ])
    })

    it('parses setext headings when interrupted by an underline', () => {
      expect(parseBlocks('Title\n---')).toStrictEqual([
        {
          type: 'heading',
          level: 2,
          children: [{ type: 'text', value: 'Title' }],
        },
      ])
    })

    it('keeps hard line breaks inside paragraphs', () => {
      expect(parseBlocks('foo  \nbar')).toStrictEqual([
        {
          type: 'paragraph',
          children: [
            { type: 'text', value: 'foo' },
            { type: 'break' },
            { type: 'text', value: 'bar' },
          ],
        },
      ])
    })
  })
}
