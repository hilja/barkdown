// oxfmt-ignore
type Token =
  | BlockquoteToken | BreakToken | CodeBlockToken | CodeToken | EmToken
  | HeadingToken | HrToken | HtmlToken | ImgToken | InlineRootToken
  | LinkToken | ListItemToken | ListToken | ParagraphToken | StrikeToken
  | StrongToken | TextToken

type BlockquoteToken = { type: 'blockquote'; children: Token[] }
type BreakToken = { type: 'break' }
type CodeBlockToken = {
  type: 'code_block'
  lang?: string
  value: string
  indent: boolean
}
type CodeToken = { type: 'code'; code: string }
type EmToken = { type: 'em'; children: Token[] }
type HeadingToken = { type: 'heading'; level: number; children: Token[] }
type HrToken = { type: 'hr' }
type HtmlToken = { type: 'html'; value: string }
type ImgToken = { type: 'img'; alt: string; src: string; title?: string }
type InlineRootToken = { type: 'inline_root'; children: Token[] }
type LinkToken = {
  type: 'link'
  href: string
  title?: string
  children: Token[]
}
type ListItemToken = { type: 'list_item'; children: Token[] }
type ListToken = {
  type: 'list'
  ordered: boolean
  start?: number
  tight?: boolean
  items: ListItemToken[]
}
type ParagraphToken = { type: 'paragraph'; children: Token[] }
type StrikeToken = { type: 'strike'; children: Token[] }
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
type InlineRule<K extends keyof GroupMap> = {
  name: string
  regex: RegExp
  handler: (
    groups: GroupMap[K],
    ctx: InlineCtx,
    match: RegExpExecArray
  ) => Token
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
type InlineCtx = {
  refs: Refs
}
/**
 * Parser options.
 *
 * - `inline`: render without wrapping block content in paragraphs
 * - `targetBlank`: add `target="_blank"` and `rel="noreferrer"` to links
 */
export type Opts = {
  inline?: boolean
  targetBlank?: boolean
}
type BalancedResult = {
  end: number
  value: string
}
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
  hr: { marker: string }
  img: { alt: string; src: string }
  indentedCode: { code: string; indent?: string; linesConsumed: number }
  listItem: { indent: string; marker: string; padding?: string; text: string }
  ref: { id: string; href: string }
  setex: { text: string; underline: string }
  strike: { text: string }
  strong: { text: string }
}

export class Scanner {
  public readonly text: string
  public pos: number

  constructor(text: string, start = 0) {
    this.text = text
    this.pos = start
  }

  // --- core navigation ---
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

  // --- conditional consumption ---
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

  // --- lookahead helpers ---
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
      const char = this.peek()
      if (char === undefined) break
      if (fn(char)) {
        if (includeMatch) this.advance()
        break
      }
      this.advance()
    }

    return this.slice(start)
  }

  // --- state management (very important for parsers) ---
  mark(): number {
    return this.pos
  }
  reset(pos: number): void {
    this.pos = pos
  }
  // --- extraction helpers ---
  slice(start: number, end = this.pos): string {
    return this.text.slice(start, end)
  }
}

// Line break placeholder
const BREAK = '__BREAK__'
const BREAK_SENTINEL = '\u001F'
const LAZY_CONTINUATION = '\u001E'

// Blocks
const ATX = /^ {0,3}(?<level>#{1,6})(?:\s+(?<text>.*))?$/
const SETEX = /^ {0,3}(?<text>.+)\n {0,3}(?<underline>=|-)+ *$/
const HR =
  /^ {0,3}(?<marker>-(?:[ \t]*-){2,}|\*(?:[ \t]*\*){2,}|_(?:[ \t]*_){2,})[ \t]*$/
const BLOCKQUOTE = /^>(?<text>.*)$/
const FENCE = /^(?<fence>`{3,}|~{3,})(?<lang>[\w-]+)?$/
const INDENT = /^(?<indent> {4}| {0,3}\t)/
const HTML_COMMENT = /^<!--(?:-?[^>])*-->$/

// Inline (y = sticky regex)
const STRIKE = /(?:~~(?<text>[^~].*?)~~)/y
const AUTO_LINK = /^<(?<href>[A-Za-z][A-Za-z0-9+.-]{1,31}:[^<>\s]+)>/
const EMAIL_AUTO_LINK =
  /^<(?<href>[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)>/

// Utils
const ORDERED_LIST_MARKER = /[0-9]+[.)]/
/**
 * Notice the 1: "In order to solve the problem of unwanted lists in paragraphs
 * with hard-wrapped numerals, we allow only lists starting with 1 to interrupt
 * paragraphs"
 */
const PARAGRAPH_LIST_MARKER = /^(?:[-*+]|1(\.|\)))[ \t]+/
const LIST_MARKER = /^(?:[-*+]|[0-9]+[.)])(?:[ \t]|$)/
const ATX_CLOSING = /(?<!\\)\s+#+\s*$/
const ESCAPABLE = /[!-/:-@[-`{-~]/
const HARD_BREAK = /(?:  |\\)$/
const SETEX_OPEN = /^ {0,3}(=+|-+)\s*$/
const TAB_SIZE = 4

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

const codeBlockRule: BlockRule<'codeBlock'> = {
  name: 'code_block',
  regex: FENCE,
  match({ lines, index: start }) {
    const first = lines[start] ?? ''
    const open = FENCE.exec(first)
    if (!open?.groups) return null

    const { fence, lang } = open.groups
    for (let i = start + 1; i < lines.length; i++) {
      if (lines[i] !== fence) continue

      const codeLines = lines.slice(start + 1, i)
      const code = codeLines.length > 0 ? `${codeLines.join('\n')}\n` : ''
      const full = lines.slice(start, i + 1).join('\n')
      return createMatch(full, { code, lang })
    }

    return null
  },
  handler(group, _ctx, match) {
    return {
      token: {
        type: 'code_block',
        lang: group.lang,
        value: group.code,
        indent: false,
      },
      linesConsumed: match[0].split('\n').length,
    }
  },
}

const indentedCodeRule: BlockRule<'indentedCode'> = {
  name: 'indented_code',
  regex: INDENT,
  match({ lines, index: start }) {
    let code = ''
    let open = false
    let linesConsumed = 0

    for (let i = start; i < lines.length; i++) {
      let line = lines[i] ?? ''

      if (line === '' && open) {
        const next = lines[i + 1] ?? ''
        if (next !== '' && !this.regex.exec(next)) break

        const last = lines.length === i + 1
        code += last ? '' : '\n'
        linesConsumed++
        continue
      }

      const groups = getGroups<'indentedCode'>(this.regex.exec(line))
      if (!groups) break

      if ((groups.indent?.length ?? 0) > 0) open = true

      if (open) {
        // Last line can have a line-ending which is not indented and it needs
        // to be included
        if (line !== '' && !groups.indent) break
      } else {
        open = false
        break
      }
      // Trim the indentation by visual columns so tabs are handled correctly
      line = groups.indent ? consumeColumns(line, 4) : line
      code += `${line}\n`
      linesConsumed++
    }

    if (code.length === 0 || code === '\n') return null

    return createMatch(code, { code, linesConsumed })
  },
  handler(group, _ctx, _match) {
    return {
      token: {
        type: 'code_block',
        value: group.code,
        indent: true,
      },
      linesConsumed: group.linesConsumed,
    }
  },
}

const blockquoteRule: BlockRule<'blockquote'> = {
  name: 'blockquote',
  regex: BLOCKQUOTE,
  match(ctx) {
    return this.regex.exec(ctx.line)
  },
  handler(_group, { index, lines, refs, opts }) {
    const quotedLines: string[] = []
    let i = index

    while (i < lines.length) {
      const line = lines[i] ?? ''
      const match = this.regex.exec(line)
      const group = getGroups<'blockquote'>(match)

      if (group) {
        const rawText = group.text
        const text =
          rawText[0] === ' '
            ? rawText.slice(1)
            : rawText[0] === '\t'
              ? expandTabs(consumeColumns(rawText, 1, 1), 2)
              : rawText

        quotedLines.push(text)
        i++
        continue
      }

      if (
        quotedLines.length > 0 &&
        line.trim() !== '' &&
        !ATX.test(line) &&
        !FENCE.test(line) &&
        !HR.test(line) &&
        !HTML_COMMENT.test(line) &&
        !INDENT.test(line) &&
        !PARAGRAPH_LIST_MARKER.test(line)
      ) {
        quotedLines.push(`${LAZY_CONTINUATION}${line}`)
        i++
        continue
      }

      break
    }

    return {
      token: {
        type: 'blockquote',
        children: tokenizeBlockquote(quotedLines, refs, opts),
      },
      linesConsumed: i - index,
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
        level: group.level.length,
        children: tokenizeInline(text, ctx.refs),
      },
      linesConsumed: 1,
    }
  },
}

const setexRule: BlockRule<'setex'> = {
  name: 'setex',
  regex: SETEX,
  match(ctx) {
    return this.regex.exec(ctx.line + '\n' + ctx.next)
  },
  handler(group, ctx) {
    return {
      token: {
        type: 'heading',
        // Setex headings only have two levels
        level: group.underline[0] === '=' ? 1 : 2,
        children: tokenizeInline(group.text, ctx.refs),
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

function listFactory(regexPart: RegExp): BlockRule<'listItem'> {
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

const htmlCommentRule: BlockRule<any> = {
  name: 'html_comment',
  regex: HTML_COMMENT,
  match(ctx) {
    return ctx.line.trim() === '' ? null : this.regex.exec(ctx.line)
  },
  handler(_groups, ctx) {
    return {
      token: createHtmlToken(`${ctx.line}\n`),
      linesConsumed: 1,
    }
  },
}

const PARAGRAPH_BREAKS = new RegExp(
  [
    ATX.source,
    BLOCKQUOTE.source,
    FENCE.source,
    HR.source,
    HTML_COMMENT.source,
    PARAGRAPH_LIST_MARKER.source,
  ].join('|')
)

const paragraphRule: BlockRule<any> = {
  name: 'paragraph',
  regex: /.*/,
  match(ctx) {
    return ctx.line.trim() === '' ? null : this.regex.exec(ctx.line)
  },
  handler(_groups, { lines, index, opts, refs }) {
    const out: string[] = []
    let i = index

    while (i < lines.length) {
      const line = lines[i] ?? ''

      // Interrupt paragraphs
      if (PARAGRAPH_BREAKS.test(line)) break

      // Setex heading
      if (!opts.inline && out.length > 0 && SETEX_OPEN.test(line)) {
        break
      }

      // In block mode, blank lines end the current paragraph so the next
      // paragraph can be wrapped separately. In inline mode, keep collecting
      // and turn blank lines into <br /> markers instead
      if (line.trim() === '') {
        if (!opts.inline) break

        const next = lines[i + 1] ?? ''
        if (next.trim() !== '') out.push(BREAK)
        i++
        continue
      }

      out.push(line)
      i++
    }

    const underline = lines[i] ?? ''
    const isSetex = !opts.inline && out.length > 0 && SETEX_OPEN.test(underline)

    return {
      token: isSetex
        ? {
            type: 'heading',
            level: underline.trimStart()[0] === '=' ? 1 : 2,
            children: tokenizeInline(out.join('\n'), refs),
          }
        : {
            type: opts.inline ? 'inline_root' : 'paragraph',
            children: tokenizeInlineWithBreaks(out, refs, !opts.inline),
          },
      linesConsumed: i - index + (isSetex ? 1 : 0),
    }
  },
}

// Order is critical here, most of the things have to come before setex,
// otherwise an hr --- after a list turns the list into an h2
const BLOCK_RULES: BlockRule<any>[] = [
  codeBlockRule, // must be first
  indentedCodeRule,
  atxRule,
  hrRule,
  // Individual list rules because mixed bullets start a new list
  listFactory(/-/), // lists before setex
  listFactory(/\*/),
  listFactory(/\+/),
  listFactory(/[0-9]+\./),
  listFactory(/[0-9]+\)/),
  blockquoteRule, // before setex
  setexRule,
  htmlCommentRule,
  paragraphRule, // fallback last
]
// Blockquotes reuse block parsing, but inline-only fallback is handled
// separately
const QUOTE_RULES = BLOCK_RULES.slice(0, -1)

function readHtmlToken(
  scanner: Scanner
): { end: number; token: HtmlToken } | undefined {
  const start = scanner.mark()
  const match = readHtmlElement(scanner)
  if (match) {
    return {
      end: scanner.pos,
      token: createHtmlToken(match.value),
    }
  }

  scanner.reset(start)

  const open = readHtmlOpenTag(scanner)
  if (!open) return

  return {
    end: scanner.pos,
    token: createHtmlToken(scanner.text.slice(start, scanner.pos)),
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

const strikeRule: InlineRule<'strike'> = {
  name: 'strike',
  regex: STRIKE,
  handler(group, ctx) {
    return {
      type: 'strike',
      children: tokenizeInline(group.text, ctx.refs),
    }
  },
}

const INLINE_RULES: InlineRule<any>[] = [strikeRule]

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

  const canOpen =
    char === '*'
      ? leftFlanking
      : leftFlanking && (!rightFlanking || beforePunctuation)
  const canClose =
    char === '*'
      ? rightFlanking
      : rightFlanking && (!leftFlanking || afterPunctuation)

  return {
    end,
    delimiter: {
      char,
      token: createTextToken(text.slice(start, end)),
      length: end - start,
      canOpen,
      canClose,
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

function normalizeCodeSpan({
  raw,
  ticks,
  before = '',
  after = '',
}: {
  raw: string
  ticks: number
  before?: string
  after?: string
}): string {
  let code = raw.replaceAll('\n', ' ')

  // Collapse exactly one surrounding space, but only regular spaces and only
  // when there is a non-space character inside
  if (code.startsWith(' ') && code.endsWith(' ') && /[^ ]/.test(code)) {
    code = code.slice(1, -1)
  }

  // Multi-backtick spans preserve shorter backtick runs as literal code, but
  // only for the simple standalone case. If the span is multiline or touches
  // surrounding text, keep the content as-is.
  const touchesText = /[0-9A-Za-z]/.test(before) || /[0-9A-Za-z]/.test(after)
  if (ticks > 1 && !raw.includes('`') && !/[\r\n]/.test(raw) && !touchesText) {
    const wrapper = '`'.repeat(ticks - 1)
    code = wrapper + code + wrapper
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
        code: normalizeCodeSpan({
          raw: text.slice(open.end, closeStart),
          ticks: open.ticks,
          before: text[start - 1],
          after: scanner.peek(),
        }),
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
  let i = 0

  while (i < lines.length) {
    const ref = readReferenceDefinition(lines, i)
    if (ref) {
      i += ref.linesConsumed
      continue
    }

    const block = matchBlock(makeBlockCtx(lines, i, refs, opts), QUOTE_RULES)
    if (block) {
      tokens.push(block.token)
      i += block.linesConsumed
      continue
    }

    const inlineLines: string[] = []
    while (i < lines.length) {
      const ref = readReferenceDefinition(lines, i)
      if (ref) {
        i += ref.linesConsumed
        continue
      }

      const block = matchBlock(makeBlockCtx(lines, i, refs, opts), QUOTE_RULES)
      if (block) break
      inlineLines.push(lines[i] || '')
      i++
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
    .replaceAll('ß', 'ss')
}

/**
 * Extracts the groups from a regex match, typed according to the GroupMap.
 */
function getGroups<K extends keyof GroupMap>(
  match: RegExpExecArray | null
): GroupMap[K] | null {
  return (match?.groups as GroupMap[K] | undefined) ?? null
}

function esc(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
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
        case 'strike':
        case 'link':
        case 'inline_root':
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

type MdUrl = { href: string; title?: string }

const CHAR_REG = /&(?:#x[0-9A-Fa-f]+|#[0-9]+|[A-Za-z][A-Za-z0-9]+);/g
const CHAR_MAP: Record<string, string> = {
  amp: '&',
  apos: "'",
  auml: 'ä',
  gt: '>',
  lt: '<',
  nbsp: '\u00A0',
  quot: '"',
}

function decodeHtmlEntities(val: string) {
  return val.replace(CHAR_REG, match => {
    // &gt; -> gt
    const body = match.slice(1, -1)
    if (body.startsWith('#')) {
      const [offset, radix] = body[1] === 'x' ? [16, 2] : [10, 1]
      const code = Number.parseInt(body.slice(offset), radix)
      return Number.isNaN(code) ? match : String.fromCodePoint(code)
    }
    return CHAR_MAP[body] ?? match
  })
}

function skipLinkWhitespace(scanner: Scanner): number | undefined {
  return scanner.skipWhitespace(true)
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
    const escaped = readEscape(scanner)
    if (escaped) continue

    const char = scanner.peek()
    if (char === undefined || isInlineWhitespace(char) || char === '\n') {
      break
    }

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

function scanMdUrl(
  values: string,
  start = 0
): (MdUrl & { end: number }) | undefined {
  const scanner = new Scanner(values, start)

  // skip leading whitespace
  if (skipLinkWhitespace(scanner) === undefined) return

  // parse destination
  const destination = readLinkDestination(scanner)
  if (!destination) return

  // skip whitespace before optional title
  if (skipLinkWhitespace(scanner) === undefined) return

  let title: string | undefined

  // optional title
  if (!scanner.eof()) {
    const next = scanner.peek()

    // subtle CommonMark rule:
    // no whitespace between destination and title opener is invalid
    if (scanner.pos === destination.end && isLinkTitleOpener(next)) {
      return
    }

    if (isLinkTitleOpener(next)) {
      const parsedTitle = readLinkTitle(scanner)
      if (!parsedTitle) return

      title = decodeHtmlEntities(unescapeMdEscapes(parsedTitle.title))
    }
  }

  return {
    href: decodeHtmlEntities(unescapeMdEscapes(destination.href)),
    title,
    end: scanner.pos,
  }
}

/**
 * This util parses Markdown link and image URL string.
 * Href title combo string: `</foo> "foo"` or `<foo bar> 'foo'` or `foo (foo)`
 */
function parseMdUrl(values: string): MdUrl | undefined {
  const parsed = scanMdUrl(values)
  if (!parsed) return

  const tail = values.slice(parsed.end).trim()
  if (tail !== '') return

  return {
    href: parsed.href,
    title: parsed.title,
  }
}

function parseInlineLink(
  scanner: Scanner
): (MdUrl & { end: number }) | undefined {
  const start = scanner.mark()
  if (scanner.peek() !== '(') return

  scanner.advance()

  let angle = false
  let quote: '"' | "'" | '' = ''
  let depth = 0

  while (!scanner.eof()) {
    const escaped = readEscape(scanner)
    if (escaped) continue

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
        const raw = scanner.text.slice(start + 1, scanner.pos)
        scanner.advance()

        if (raw.trim() === '') return { end: scanner.pos, href: '' }

        const url = parseMdUrl(raw)
        if (!url) {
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

  const chunk: string[] = []
  for (let i = start; i < lines.length; i++) {
    const line = lines[i] ?? ''
    chunk.push(line)
    if (line.trim() === '') break
  }

  const text = chunk.join('\n')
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

  for (let i = 0; i < chunk.length; i++) {
    end += (chunk[i] ?? '').length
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
  )
    return true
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

function readHtmlOpenTag(
  scanner: Scanner
): { end: number; tag: string } | undefined {
  const start = scanner.mark()
  if (scanner.peek() !== '<') return

  scanner.advance()

  const first = scanner.peek()
  if (!first || !/[A-Za-z]/.test(first)) {
    scanner.reset(start)
    return
  }

  scanner.advance()
  while (/[0-9A-Za-z-]/.test(scanner.peek() ?? '')) scanner.advance()

  const tag = scanner.text.slice(start + 1, scanner.pos)
  const next = scanner.peek()
  if (next && next !== '>' && next !== '/' && !/\s/.test(next)) {
    scanner.reset(start)
    return
  }

  let quote: '"' | "'" | '' = ''

  while (!scanner.eof()) {
    const char = scanner.peek()
    if (char === undefined) break

    if (quote) {
      if (char === quote) quote = ''
      scanner.advance()
      continue
    }

    if (isQuoteDelimiter(char)) {
      quote = char as '"' | "'"
      scanner.advance()
      continue
    }

    if (char === '>') {
      scanner.advance()
      return { tag, end: scanner.pos }
    }

    scanner.advance()
  }

  scanner.reset(start)
  return undefined
}

function readHtmlCloseTag(scanner: Scanner, tag: string): number | undefined {
  const start = scanner.mark()
  if (scanner.peek() !== '<' || scanner.peek(1) !== '/') return

  scanner.advanceBy(2)

  if (scanner.text.slice(scanner.pos, scanner.pos + tag.length) !== tag) {
    scanner.reset(start)
    return
  }

  scanner.advanceBy(tag.length)

  const next = scanner.peek()
  if (next && /[0-9A-Za-z-]/.test(next)) {
    scanner.reset(start)
    return
  }

  while (/\s/.test(scanner.peek() ?? '')) scanner.advance()

  if (scanner.peek() !== '>') {
    scanner.reset(start)
    return
  }

  scanner.advance()
  return scanner.pos
}

function readHtmlElement(scanner: Scanner): BalancedResult | undefined {
  const start = scanner.mark()
  const open = readHtmlOpenTag(scanner)
  if (!open) return

  let depth = 1

  while (!scanner.eof()) {
    const cursor = scanner.mark()

    const closeEnd = readHtmlCloseTag(scanner, open.tag)
    if (closeEnd) {
      depth--
      if (depth === 0) {
        return {
          value: scanner.text.slice(start, scanner.pos),
          end: scanner.pos,
        }
      }
      continue
    }

    scanner.reset(cursor)

    const nested = readHtmlOpenTag(scanner)
    if (nested?.tag === open.tag) {
      depth++
      continue
    }

    scanner.reset(cursor)
    scanner.advance()
  }

  scanner.reset(start)
  return undefined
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
        case 'em':
        case 'strong':
        case 'strike':
        case 'link':
        case 'paragraph':
        case 'heading':
        case 'inline_root':
        case 'blockquote':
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
        case 'break':
        case 'code':
        case 'code_block':
        case 'hr':
        case 'html':
        case 'img':
          return [token]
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
  let pendingBreaks = 0

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    if (line.trim() === '') continue

    // Delay placeholder breaks until real content follows
    if (line === BREAK) {
      if (seen || segment !== '') pendingBreaks++
      continue
    }

    // Hard line breaks, a double-space or a backslash, trim them out from the
    // line though. But inside code spans and HTML tags line endings are kept
    // literal.
    const followsHardBreak = pendingBreaks > 0
    const continuesLine = pendingBreaks === 0 && (seen || segment !== '')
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

    if (pendingBreaks > 0) {
      segment = segment.replace(/[ \t]+$/u, '')
      segment += BREAK_SENTINEL.repeat(pendingBreaks)
      pendingBreaks = 0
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

    // Delay hard breaks too so trailing artifacts are dropped in one place
    if (hasHardBreak) pendingBreaks++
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
  let i = 0

  while (i < lines.length) {
    const ref = readReferenceDefinition(lines, i)
    if (ref) {
      i += ref.linesConsumed
      continue
    }

    const ctx = makeBlockCtx(lines, i, refs, opts)
    const block = matchBlock(ctx)

    if (!block) {
      i++
      continue
    }

    tokens.push(block.token)
    i += block.linesConsumed
  }

  return tokens
}

/**
 * Tokenizes inline text, applying inline rules from `INLINE_RULES`.
 */
function tokenizeInline(text: string, refs: Refs): Token[] {
  const tokens: Token[] = []
  const delimiters: DelimiterRun[] = []
  const scanner = new Scanner(text)

  while (!scanner.eof()) {
    const start = scanner.pos
    let matched = false

    // Handle escapes
    const escaped = readEscape(scanner)
    if (escaped) {
      tokens.push(createTextToken(escaped.value))
      continue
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
            ? readBalanced(new Scanner(text, start + 1), '[', ']')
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
        // Find href for the ref link.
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

    // Parse rest of the rules with regex
    for (const rule of INLINE_RULES) {
      // Important! Set the lastIndex to cursor before calling exec. Because
      // of sticky regex (y), if using global (g) we'd have to clone
      rule.regex.lastIndex = scanner.pos
      const match = rule.regex.exec(text)
      if (!match) continue

      const nextCursor = rule.regex.lastIndex
      // Must advance or risk an infinite loop
      if (nextCursor <= scanner.pos) {
        throw new Error(`Inline rule "${rule.name}" did not advance cursor`)
      }

      tokens.push(rule.handler(match.groups, { refs }, match))
      scanner.reset(nextCursor)
      matched = true
      break
    }

    if (!matched) {
      tokens.push(createTextToken(scanner.advance()!))
    }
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
  const prevListIndex = prevGroup
    ? Number.parseInt(prevGroup.marker, 10)
    : undefined
  // In a list like so:
  // - 1. foo
  // - 2. bar
  // - 3) baz
  // Baz should start a new list, check it from previousIndex
  const hasStart = !prevListIndex && !Number.isNaN(listIndex) && listIndex > 1

  return hasStart ? listIndex : undefined
}

function findNextNonBlankLine(lines: string[], start: number) {
  for (let i = start; i < lines.length; i++) {
    if ((lines[i] ?? '').trim() !== '') return i
  }
  return -1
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

function normalizeListContinuation(
  line: string,
  contentIndent: number,
  listIndent: number
) {
  const indent = getIndent(line)
  const strip =
    indent >= contentIndent ? contentIndent : Math.max(listIndent, indent - 1)

  return stripListIndent(line, strip)
}

function isSameListIndent(indent: number, listIndent: number) {
  return indent >= listIndent && indent <= listIndent + 3
}

function getListItem(regex: RegExp, line: string) {
  const indent = line.match(/^[ \t]*/)?.[0] ?? ''
  const markerMatch = new RegExp(`^(?:${regex.source})`).exec(
    line.slice(indent.length)
  )
  if (!markerMatch) return null

  const marker = markerMatch[0]
  const rawText = line.slice(indent.length + marker.length)

  if (rawText !== '' && !isInlineWhitespace(rawText[0])) return null

  return {
    indent,
    marker,
    padding: ' ',
    text:
      rawText === ''
        ? ''
        : consumeColumns(rawText, 1, getIndent(indent) + marker.length, true),
  }
}

function hasLooseListItem(bodyLines: string[], children: Token[]) {
  let fence = ''
  let sawBlank = false

  for (let i = 0; i < bodyLines.length; i++) {
    const line = bodyLines[i] ?? ''
    const match = FENCE.exec(line)

    if (match?.groups?.fence) {
      if (!fence) {
        fence = match.groups.fence
      } else if (match.groups.fence === fence) {
        fence = ''
      }
      continue
    }

    if (fence || line.trim() !== '') continue

    sawBlank = true

    const next = findNextNonBlankLine(bodyLines, i + 1)
    if (next < 0) continue

    let prev = i - 1
    while (prev >= 0 && (bodyLines[prev] ?? '').trim() === '') prev--

    const prevLine = (bodyLines[prev] ?? '').trimStart()
    const nextLine = (bodyLines[next] ?? '').trimStart()

    if (!LIST_MARKER.test(prevLine) && !LIST_MARKER.test(nextLine)) return true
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
  const group = getListItem(regex, lines[start] ?? '')
  if (!group) return null
  const { indent, marker } = group

  const contentIndent = getIndent(indent) + marker.length + 1
  const bodyLines = [group.text]
  let i = start + 1

  while (i < lines.length) {
    const line = lines[i] ?? ''

    if (line.trim() === '') {
      const next = findNextNonBlankLine(lines, i + 1)
      const nextLine = lines[next] ?? ''
      const nextGroup = next >= 0 ? getListItem(regex, nextLine) : null

      if (
        nextGroup &&
        isSameListIndent(getIndent(nextGroup.indent), listIndent) &&
        getIndent(nextGroup.indent) < contentIndent
      ) {
        break
      }

      if (
        next >= 0 &&
        INDENT.test(nextLine) &&
        getIndent(nextLine) < contentIndent
      ) {
        break
      }

      bodyLines.push('')
      i++
      continue
    }

    const nextGroup = getListItem(regex, line)
    if (
      nextGroup &&
      isSameListIndent(getIndent(nextGroup.indent), listIndent) &&
      getIndent(nextGroup.indent) < contentIndent
    ) {
      break
    }

    if (getIndent(line) < contentIndent && !nextGroup) break

    bodyLines.push(normalizeListContinuation(line, contentIndent, listIndent))
    i++
  }

  return { group, bodyLines, nextIndex: i }
}

function parseList(
  lines: string[],
  start: number,
  refs: Refs,
  regex: RegExp
): [ListToken, number] {
  const first = getListItem(regex, lines[start] ?? '')
  const listIndent = first ? getIndent(first.indent) : 0
  const root: ListToken = {
    type: 'list',
    ordered: ORDERED_LIST_MARKER.test(first?.marker ?? ''),
    tight: true,
    items: [],
  }
  let i = start
  let prev = ''

  while (i < lines.length) {
    if (HR.test(lines[i] ?? '')) break

    if ((lines[i] ?? '').trim() === '') {
      const next = findNextNonBlankLine(lines, i + 1)
      const nextGroup = next >= 0 ? getListItem(regex, lines[next] ?? '') : null

      if (
        !nextGroup ||
        !isSameListIndent(getIndent(nextGroup.indent), listIndent)
      ) {
        break
      }

      root.tight = false
      i = next
      continue
    }

    const item = readListItem(lines, i, regex, listIndent)
    if (!item || !isSameListIndent(getIndent(item.group.indent), listIndent)) {
      break
    }

    root.start =
      root.start ?? getListStartPosition(regex, prev, item.group.marker)

    const children = tokenizeBlocks(item.bodyLines, refs, {})
    if (hasLooseListItem(item.bodyLines, children)) root.tight = false

    root.items.push({ type: 'list_item', children })

    prev = lines[i] ?? ''
    i = item.nextIndex
  }

  return [root, i]
}

function extractReferences(lines: string[]) {
  const refs: Refs = {}
  let i = 0
  let prevParagraphLike = false

  while (i < lines.length) {
    const line = lines[i] ?? ''

    if (line.trim() === '') {
      prevParagraphLike = false
      i++
      continue
    }

    if (FENCE.test(line)) {
      const open = FENCE.exec(line)?.groups?.fence
      i++
      while (i < lines.length && (lines[i] ?? '') !== open) i++
      if (i < lines.length) i++
      prevParagraphLike = false
      continue
    }

    if (INDENT.test(line)) {
      i++
      while (i < lines.length) {
        const next = lines[i] ?? ''
        if (next === '' || INDENT.test(next)) {
          i++
          continue
        }
        break
      }
      prevParagraphLike = false
      continue
    }

    if (BLOCKQUOTE.test(line)) {
      const quoted: string[] = []
      while (i < lines.length) {
        const group = getGroups<'blockquote'>(BLOCKQUOTE.exec(lines[i] ?? ''))
        if (!group) break
        quoted.push(group.text)
        i++
      }

      Object.assign(refs, extractReferences(quoted))
      prevParagraphLike = false
      continue
    }

    const ref = readReferenceDefinition(lines, i)
    if (ref) {
      if (!prevParagraphLike) {
        const id = normalizeRefId(ref.id)
        if (!refs[id]) refs[id] = { href: ref.href, title: ref.title }
      }

      prevParagraphLike = false
      i += ref.linesConsumed
      continue
    }

    prevParagraphLike = !PARAGRAPH_BREAKS.test(line)
    i++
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

        const text = render(child.children, opts).trim()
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
      return `<p>${render(token.children, opts).trim()}</p>\n`
    case 'hr':
      return '<hr />\n'
    case 'break':
      return '<br />\n'
    case 'inline_root':
      return render(token.children, opts)
    case 'strong':
      return `<strong>${render(token.children, opts)}</strong>`
    case 'strike':
      return `<s>${render(token.children, opts)}</s>`
    case 'em':
      return `<em>${render(token.children, opts)}</em>`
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
      const start = token.start ? ` start="${token.start}"` : ''
      return `<${tag + start}>\n${token.items
        .map(item => renderListItem(item, opts, token.tight))
        .join('')}</${tag}>\n`
    default:
      return ''
  }
}

export function barkdown(input: string, opts: Opts = {}): string {
  input = input.replaceAll('\u0000', '\uFFFD')
  const lines = input.split('\n')
  const refs = extractReferences(lines)
  const tokens = tokenizeBlocks(lines, refs, opts)

  return render(tokens, opts).replace(/^\n+/, '')
}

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
          href: 'a@b.com',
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

    it('reads nested html tokens with scanner state', () => {
      const scanner = new Scanner('<a><a>x</a></a>')

      expect(readHtmlToken(scanner)).toStrictEqual({
        end: 15,
        token: { type: 'html', value: '<a><a>x</a></a>' },
      })
      expect(scanner.pos).toBe(15)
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
      expect(skipLinkWhitespace(parts)).toBe(11)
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
}
