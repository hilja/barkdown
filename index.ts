// Replaced at build time. A standalone copy defaults to CommonMark.
declare const __BARKDOWN_GFM__: boolean
const GFM = typeof __BARKDOWN_GFM__ !== 'undefined' && __BARKDOWN_GFM__

/** Options for rendering trusted Markdown as HTML. */
export type Opts = {
  targetBlank?: boolean
  /** Decode a named reference, including its & and ;. Return undefined to use the built-in fallback. */
  decodeEntity?: (reference: string) => string | undefined
}

type MdUrl = { href: string; title?: string }
type Refs = Map<string, MdUrl & { position: number }>
const TAG =
  /<[A-Za-z][A-Za-z0-9-]*(?:[ \t\n]+[A-Za-z_:][A-Za-z0-9:._-]*(?:[ \t\n]*=[ \t\n]*(?:"[^"]*"|'[^']*'|[^"'=<>` \t\n]+))?)*[ \t\n]*\/?>|<\/[A-Za-z][A-Za-z0-9-]*[ \t\n]*>/y
const ENTITY =
  /&(?:#[xX][0-9a-fA-F]{1,6}|#[0-9]{1,7}|[A-Za-z][A-Za-z0-9]{1,31});/y
const ESCAPE =
  /\\([!-/:-@[-`{-~])|&(?:#[xX][0-9a-fA-F]{1,6}|#[0-9]{1,7}|[A-Za-z][A-Za-z0-9]{1,31});/g
const CHAR_MAP: Record<string, string> = {
  AElig: 'Æ',
  amp: '&',
  apos: "'",
  auml: 'ä',
  ClockwiseContourIntegral: '∲',
  copy: '©',
  Dcaron: 'Ď',
  DifferentialD: 'ⅆ',
  frac34: '¾',
  gt: '>',
  HilbertSpace: 'ℋ',
  lt: '<',
  nbsp: '\u00a0',
  ngE: '≧̸',
  ouml: 'ö',
  quot: '"',
}

function esc(text: string): string {
  return text.replace(
    /[&<>"]/g,
    char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!
  )
}

function entity(match: string, opts: Opts): string {
  if (match[1] !== '#')
    return (
      opts.decodeEntity?.(match) ??
      (Object.hasOwn(CHAR_MAP, match.slice(1, -1))
        ? CHAR_MAP[match.slice(1, -1)]!
        : match)
    )
  const code =
    match[2]!.toLowerCase() === 'x'
      ? Number.parseInt(match.slice(3), 16)
      : Number.parseInt(match.slice(2), 10)
  return String.fromCodePoint(
    !code || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)
      ? 0xfffd
      : code
  )
}

// Decode in one pass: an escaped ampersand must not start an entity.
function unescape(text: string, opts: Opts): string {
  return text.replace(
    ESCAPE,
    (match, escaped: string | undefined) => escaped ?? entity(match, opts)
  )
}

// Markdown trims only ASCII spaces, tabs, and line endings. Scanning from the
// ends avoids retrying a trailing-whitespace regex at every interior space.
function trim(text: string): string {
  let start = 0,
    end = text.length
  while (start < end && /[ \t\n]/.test(text[start]!)) start++
  while (end > start && /[ \t\n]/.test(text[end - 1]!)) end--
  return text.slice(start, end)
}

function normalizeRefId(label: string): string {
  return (
    trim(label)
      .replace(/[\t\n\r ]+/g, ' ')
      // Dotless i does not case-fold to ASCII i. Preserve it while folding runs.
      .replace(/[^ı]+/g, part => part.toLowerCase().toUpperCase())
  )
}

function at(regex: RegExp, text: string, pos: number) {
  regex.lastIndex = pos
  return regex.exec(text)
}

function whitespace(text: string, pos: number) {
  return pos + /^[ \t]*(?:\n[ \t]*)?/.exec(text.slice(pos))![0].length
}

function destination(
  text: string,
  pos: number
): { value: string; end: number } | undefined {
  const start = pos
  const angle = text[pos] === '<'
  let depth = 0
  if (angle) pos++
  const begin = pos
  for (; pos < text.length; pos++) {
    const char = text[pos]!
    if (char === '\\' && /[!-/:-@[-`{-~]/.test(text[pos + 1] ?? '')) {
      pos++
      continue
    }
    if (angle) {
      if (char === '>') return { value: text.slice(begin, pos), end: pos + 1 }
      if (char === '<' || char === '\n') return
    } else {
      if (char.charCodeAt(0) <= 32 || char === '\x7f') break
      // CommonMark permits a bounded nesting depth (at least three).
      if (char === '(' && ++depth > 32) return
      if (char === ')' && depth-- === 0) break
    }
  }
  if (!angle && depth <= 0 && pos > start)
    return { value: text.slice(start, pos), end: pos }
}

function title(
  text: string,
  pos: number
): { value: string; end: number } | undefined {
  const open = text[pos]
  if (open !== '"' && open !== "'" && open !== '(') return
  const close = open === '(' ? ')' : open
  const start = ++pos
  for (; pos < text.length; pos++) {
    const char = text[pos]
    if (char === '\\' && /[!-/:-@[-`{-~]/.test(text[pos + 1] ?? '')) {
      pos++
      continue
    }
    if (char === close) return { value: text.slice(start, pos), end: pos + 1 }
    if (open === '(' && char === '(') return
    if (char === '\n' && /^[ \t]*\n/.test(text.slice(pos + 1))) return
  }
}

function linkTarget(
  text: string,
  start: number,
  opts: Opts
): (MdUrl & { end: number }) | undefined {
  let pos = whitespace(text, start + 1)
  if (text[pos] === ')') return { href: '', end: pos + 1 }
  const dest = destination(text, pos)
  if (!dest) return
  pos = whitespace(text, dest.end)
  let caption
  if (pos > dest.end) {
    caption = title(text, pos)
    if (caption) pos = whitespace(text, caption.end)
  }
  if (text[pos] === ')')
    return {
      href: unescape(dest.value, opts),
      title: caption && unescape(caption.value, opts),
      end: pos + 1,
    }
}

const LABEL = /\[((?:\\[\s\S]|[^[\]\\]){1,999})\]/uy
function validLabelLength(label: string) {
  return (
    // CommonMark counts Unicode code points here, not grapheme clusters.
    // oxlint-disable-next-line typescript/no-misused-spread
    label.length <= 999 || (label.length <= 1998 && [...label].length <= 999)
  )
}

function readReferenceDefinition(text: string, start: number, opts: Opts) {
  const label = at(LABEL, text, start)
  if (
    !label ||
    !validLabelLength(label[1]!) ||
    !/[^ \t\n]/.test(label[1]!) ||
    text[LABEL.lastIndex] !== ':'
  )
    return
  const dest = destination(text, whitespace(text, LABEL.lastIndex + 1))
  if (!dest) return
  let pos = dest.end
  const next = whitespace(text, pos)
  const caption = next > pos ? title(text, next) : undefined
  if (caption && /^[ \t]*(?:\n|$)/.test(text.slice(caption.end)))
    pos = caption.end
  if (!/^[ \t]*(?:\n|$)/.test(text.slice(pos))) return
  const hasTitle = pos === caption?.end
  pos += /^[ \t]*(?:\n|$)/.exec(text.slice(pos))![0].length
  return {
    id: label[1]!,
    href: unescape(dest.value, opts),
    title: hasTitle ? unescape(caption!.value, opts) : undefined,
    end: pos,
  }
}

// Inlines form a flat output chain. Emphasis edits only its two delimiter
// pieces; it never searches/splices the output or recursively reparses labels.
type Piece = {
  text: string
  before: string
  after: string
  html?: string
  children?: Piece
  close?: string
  image?: boolean
  next?: Piece
}
type Delimiter = {
  piece: Piece
  char: string
  length: number
  open: boolean
  close: boolean
  index: number
  original: number
  prev?: Delimiter
  next?: Delimiter
}
type Bracket = {
  piece: Piece
  start: number
  image: boolean
  active: boolean
  bottom: Delimiter
  previous?: Bracket
  previousLink?: Bracket
  nested: boolean
}
const SPECIAL = GFM ? /[\\`&<[\]!*_~\n]/g : /[\\`&<[\]!*_\n]/g
// Look for email local parts only at word boundaries to avoid repeated scans.
const SPECIAL_WITH_LINKS =
  /[\\`&<[\]!*_~\n]|https?:\/\/|www\.|mailto:|xmpp:|(?<![\w.+-])[\w.+-]+@/gi
// CommonMark URI autolinks exclude ASCII controls and spaces.
const AUTO_LINK =
  // oxlint-disable-next-line no-control-regex
  /<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^<>\x00-\x20\x7f]*|[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*)>/y
const HTML_PREFIX = /<!--|<\?|<!\[CDATA\[|<![A-Za-z]/y
const INLINE_HTML =
  /<!--(?:>|->|[\s\S]*?-->)|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<![A-Za-z][^>]*>/y

function rawHtml(value: string) {
  return value.replace(
    /<(?=\/?(?:title|textarea|style|xmp|iframe|noembed|noframes|script|plaintext)(?:\s|\/?>))/gi,
    '&lt;'
  )
}

const WEB = /(?:https?:\/\/|www\.)([\w-]+(?:\.[\w-]+)+)/iy
const EMAIL = /(?<![\w.+-])(mailto:|xmpp:)?[\w.+-]+@[\w-]+(?:\.[\w-]+)+/iy

function uri(value: string): string {
  // Preserve existing percent escapes without decoding reserved characters.
  return encodeURI(value.toWellFormed()).replace(/%25([a-fA-F0-9]{2})/g, '%$1')
}

function linkHtml(url: MdUrl, image: boolean, opts: Opts): [string, string] {
  const caption = url.title ? ` title="${esc(url.title)}"` : ''
  return image
    ? [`<img src="${esc(uri(url.href))}" alt="`, `"${caption} />`]
    : [
        `<a href="${esc(uri(url.href))}"${caption}${opts.targetBlank ? ' target="_blank" rel="noreferrer"' : ''}>`,
        '</a>',
      ]
}

function inline(text: string, refs: Refs, opts: Opts): string {
  const head: Piece = { text: '', before: '', after: '' }
  let tail = head
  const root: Delimiter = {
    piece: head,
    char: '',
    length: 0,
    open: false,
    close: false,
    index: -1,
    original: 0,
  }
  let last = root
  let serial = 0
  let bracket: Bracket | undefined
  let linkBracket: Bracket | undefined
  const backticks = new Map<number, number>()
  let scannedTicks = false
  const failedHtml = new Set<string>()

  // Keep the single-character search separate from the longer URL prefixes.
  const hasLinks =
    GFM && (text.includes('@') || /https?:\/\/|www\./i.test(text))
  const special = hasLinks ? SPECIAL_WITH_LINKS : SPECIAL
  let hostEnd = 0

  function extendedLink(pos: number) {
    const before = text[pos - 1] ?? ' '
    const web = pos >= hostEnd && /[\s*_~(]/.test(before) && at(WEB, text, pos)
    if (web) {
      // A www. inside an invalid host would have the same invalid suffix.
      hostEnd = WEB.lastIndex
      const host = web[1]!.split('.')
      if (host.at(-2)!.includes('_') || !/^[^_]+_*$/.test(host.at(-1)!)) return
      let end = hostEnd,
        balance = 0
      while (end < text.length && !/[\s<]/.test(text[end]!)) {
        if (text[end] === '(') balance++
        if (text[end] === ')') balance--
        end++
      }
      while (end > pos) {
        const c = text[end - 1]!
        if (c === ')' && balance < 0) balance++
        else if (c === ';') {
          let i = end - 1
          while (i > pos && /[a-z0-9]/i.test(text[i - 1]!)) i--
          if (i === end - 1 || text[i - 1] !== '&') break
          end = i
        } else if (!/[?!.,:*_~]/.test(c)) break
        end--
      }
      if (web[1]!.endsWith('_') && end >= hostEnd) return
      const label = text.slice(pos, end)
      return { label, href: /^www/i.test(label) ? 'http://' + label : label }
    }
    const email = at(EMAIL, text, pos)
    if (!email || /[-_]$/.test(email[0])) return
    let label = email[0]
    if (email[1]?.toLowerCase() === 'xmpp:')
      label += at(/\/[a-z0-9@.]+/iy, text, pos + label.length)?.[0] ?? ''
    return { label, href: email[1] ? label : 'mailto:' + label }
  }

  function append(value: string, html?: string) {
    const piece: Piece = { text: value, before: '', after: '', html }
    tail.next = piece
    tail = piece
    return piece
  }
  function deactivateLinks() {
    // Visit only link openers: unmatched image openers must not be rescanned.
    for (
      let previous = linkBracket;
      previous?.active;
      previous = previous.previousLink
    )
      previous.active = false
  }
  function remove(delimiter: Delimiter) {
    delimiter.prev!.next = delimiter.next
    if (delimiter.next) delimiter.next.prev = delimiter.prev
    else last = delimiter.prev!
  }
  function emphasis(bottom: Delimiter) {
    let closer: Delimiter | undefined = bottom.next
    if (!closer) return
    // Two emphasis markers × two flanking states × three remainders,
    // plus one slot per allowed strikethrough length.
    // oxlint-disable-next-line unicorn/no-new-array
    const lower = new Array<number>(GFM ? 14 : 12).fill(bottom.index)
    while (closer) {
      if (!closer.close) {
        closer = closer.next
        continue
      }
      const key =
        GFM && closer.char === '~'
          ? 11 + closer.length
          : (closer.char === '*' ? 0 : 6) +
            (closer.open ? 3 : 0) +
            (closer.original % 3)
      let opener = closer.prev
      while (opener && opener.index > lower[key]!) {
        if (
          opener.open &&
          opener.char === closer.char &&
          (GFM && closer.char === '~'
            ? opener.length === closer.length
            : !(opener.close || closer.open) ||
              (opener.original + closer.original) % 3 !== 0 ||
              (opener.original % 3 === 0 && closer.original % 3 === 0))
        )
          break
        opener = opener.prev
      }
      if (!opener || opener.index <= lower[key]!) {
        lower[key] = closer.prev!.index
        const next = closer.next
        if (!closer.open) remove(closer)
        closer = next
        continue
      }
      const used = Math.min(opener.length, closer.length) >= 2 ? 2 : 1
      const tag =
        GFM && closer.char === '~' ? 'del' : used === 2 ? 'strong' : 'em'
      opener.length -= used
      closer.length -= used
      opener.piece.text = opener.char.repeat(opener.length)
      closer.piece.text = closer.char.repeat(closer.length)
      opener.piece.after = `<${tag}>` + opener.piece.after
      closer.piece.before += `</${tag}>`
      while (opener.next !== closer) remove(opener.next!)
      if (opener.length === 0) remove(opener)
      if (closer.length === 0) {
        const next = closer.next
        remove(closer)
        closer = next
      }
    }
    while (bottom.next) remove(bottom.next)
  }
  // Delay rendering links/images until all enclosing brackets are resolved.
  // An image needs its children's plain text, not their already-rendered HTML.
  // The work stack visits nested descriptions once without recursive calls.
  function contents() {
    const output: string[] = []
    const work: { piece?: Piece; plain: boolean; suffix: string }[] = [
      { piece: head.next, plain: false, suffix: '' },
    ]
    while (work.length > 0) {
      const frame = work.at(-1)!
      const piece = frame.piece
      if (!piece) {
        output.push(frame.suffix)
        work.pop()
        continue
      }
      frame.piece = piece.next
      if (!frame.plain) output.push(piece.before)
      if (piece.close !== undefined) {
        if (!frame.plain) output.push(piece.html!)
        work.push({
          piece: piece.children,
          plain: frame.plain || !!piece.image,
          suffix: frame.plain ? '' : piece.close + piece.after,
        })
      } else
        output.push(
          frame.plain
            ? esc(piece.text)
            : (piece.html ?? esc(piece.text)) + piece.after
        )
    }
    return output.join('')
  }

  let pos = 0
  while (pos < text.length) {
    if (pos === 0 || text[pos - 1] === '\n') {
      while (text[pos] === ' ' || text[pos] === '\t') pos++
      if (pos === text.length) break
    }
    const start = pos
    const char = text[pos]!
    if (char === '\\' && /[!-/:-@[-`{-~]/.test(text[pos + 1] ?? '')) {
      append(text[pos + 1]!)
      pos += 2
      continue
    }
    if ((char === '\\' && text[pos + 1] === '\n') || char === '\n') {
      let hard = char !== '\n'
      pos = text.indexOf('\n', pos) + 1
      // Trim only source whitespace, never decoded entity contents.
      if (char === '\n') {
        let spaces = 0
        while (text[start - spaces - 1] === ' ') spaces++
        if (spaces) tail.text = tail.text.slice(0, -spaces)
        hard = spaces >= 2
      }
      append('\n', hard ? '<br />\n' : '\n')
      continue
    }
    if (char === '&') {
      const match = at(ENTITY, text, pos)
      if (match?.index === pos) {
        append(entity(match[0], opts))
        pos += match[0].length
        continue
      }
    }
    if (char === '<') {
      const auto = at(AUTO_LINK, text, pos)
      if (auto) {
        const label = auto[1]!
        append(
          label,
          linkHtml(
            { href: label.includes(':') ? label : 'mailto:' + label },
            false,
            opts
          ).join(esc(label))
        )
        // The no-nested-links rule applies to autolinks too.
        deactivateLinks()
        pos += auto[0].length
        continue
      }
      const prefix = at(HTML_PREFIX, text, pos)?.[0]
      let html
      if (prefix && !failedHtml.has(prefix)) {
        html = at(INLINE_HTML, text, pos)
        // No terminator anywhere in the remaining input: do not rescan it
        // for every subsequent occurrence of the same opener.
        if (!html) failedHtml.add(prefix)
      }
      html ??= at(TAG, text, pos)
      if (html) {
        append(html[0], GFM ? rawHtml(html[0]) : html[0])
        pos += html[0].length
        continue
      }
    }
    if (char === '`') {
      while (text[pos] === '`') pos++
      const length = pos - start
      let end = pos
      let found = -1
      if (!scannedTicks || (backticks.get(length) ?? -1) >= pos) {
        while ((end = text.indexOf('`', end)) >= 0) {
          const begin = end
          while (text[end] === '`') end++
          backticks.set(
            end - begin,
            Math.max(begin, backticks.get(end - begin) ?? 0)
          )
          if (end - begin === length) {
            found = begin
            break
          }
        }
        if (end < 0) scannedTicks = true
      }
      if (found >= 0) {
        let code = text.slice(pos, found).replace(/\n/g, ' ')
        if (code.startsWith(' ') && code.endsWith(' ') && /[^ ]/.test(code))
          code = code.slice(1, -1)
        append(code, `<code>${esc(code)}</code>`)
        pos = end
      } else append(text.slice(start, pos))
      continue
    }
    // Explicit links and images own their labels and closing brackets.
    if (hasLinks && !bracket) {
      const link = extendedLink(pos)
      if (link) {
        append(link.label, linkHtml(link, false, opts).join(esc(link.label)))
        pos += link.label.length
        continue
      }
    }
    if (char === '*' || char === '_' || (GFM && char === '~')) {
      while (text[pos] === char) pos++
      const piece = append(text.slice(start, pos))
      if (GFM && char === '~' && pos - start > 2) continue
      const before = text.slice(Math.max(0, start - 2), start) || '\n'
      const after = text.slice(pos, pos + 2) || '\n'
      const bw = /[\p{Zs}\t\n\r\f]$/u.test(before),
        aw = /^[\p{Zs}\t\n\r\f]/u.test(after)
      const bp = /[\p{P}\p{S}]$/u.test(before),
        ap = /^[\p{P}\p{S}]/u.test(after)
      const left = !aw && (!ap || bw || bp),
        right = !bw && (!bp || aw || ap)
      const delimiter: Delimiter = {
        piece,
        char,
        length: pos - start,
        original: pos - start,
        open: left && (char !== '_' || !right || bp),
        close: right && (char !== '_' || !left || ap),
        index: serial++,
        prev: last,
      }
      last.next = delimiter
      last = delimiter
      continue
    }
    if (char === '[' || (char === '!' && text[pos + 1] === '[')) {
      const image = char === '!'
      if (bracket) bracket.nested = true
      bracket = {
        piece: append(image ? '![' : '['),
        start: pos + (image ? 2 : 1),
        image,
        active: true,
        bottom: last,
        previous: bracket,
        previousLink: linkBracket,
        nested: false,
      }
      if (!image) linkBracket = bracket
      pos += image ? 2 : 1
      continue
    }
    if (char === ']' && bracket) {
      const open = bracket
      bracket = open.previous
      if (!open.image) linkBracket = open.previousLink
      if (open.active) {
        let url =
          text[pos + 1] === '(' ? linkTarget(text, pos + 1, opts) : undefined
        if (!url) {
          const label = at(LABEL, text, pos + 1)
          const collapsed = text.slice(pos + 1, pos + 3) === '[]'
          const key = label ? label[1]! : text.slice(open.start, pos)
          if (label || !open.nested) {
            const ref = validLabelLength(key)
              ? refs.get(normalizeRefId(key))
              : undefined
            if (ref)
              url = {
                ...ref,
                end: label ? LABEL.lastIndex : collapsed ? pos + 3 : pos + 1,
              }
          }
        }
        if (url) {
          emphasis(open.bottom)
          open.piece.children = open.piece.next
          open.piece.image = open.image
          ;[open.piece.html, open.piece.close] = linkHtml(url, open.image, opts)
          open.piece.next = undefined
          tail = open.piece
          pos = url.end
          if (!open.image) deactivateLinks()
          continue
        }
      }
    }
    const next = at(special, text, pos + 1)
    pos = next ? next.index : text.length
    append(text.slice(start, pos))
  }
  emphasis(root)
  return contents()
}

// Only open containers live on the stack. Each source line is consumed once
// at each nesting level; lazy paragraph continuations keep their original leaf.
type Block = {
  type:
    | 'root'
    | 'blockquote'
    | 'list'
    | 'item'
    | 'paragraph'
    | 'heading'
    | 'code'
    | 'html'
    | 'hr'
    | 'table'
  children: Block[]
  lines: string[]
  start: number
  end: number
  level?: number
  marker?: string
  ordered?: boolean
  number?: number
  padding?: number
  fence?: string
  indent?: number
  lang?: string
  htmlKind?: number
  align?: string[]
  firstInItem?: boolean
  close?: RegExp
}

// Track visual columns without expanding literal tabs in code or HTML.
class Line {
  pos = 0
  column = 0
  pending = 0
  private next = 0
  private endColumn = 0
  private ruleStart?: number
  readonly text: string
  constructor(text: string) {
    this.text = text
  }
  scan() {
    // Item ancestors share one indentation run. Cache its end rather than
    // scanning the remaining spaces again at every nesting level.
    if (this.pos >= this.next) {
      this.next = this.pos
      this.endColumn = this.column + this.pending
      while (this.text[this.next] === ' ' || this.text[this.next] === '\t')
        this.endColumn +=
          this.text[this.next++] === '\t' ? 4 - (this.endColumn % 4) : 1
    }
    return {
      indent: this.endColumn - this.column,
      rest: this.text.slice(this.next),
      blank: this.next === this.text.length,
    }
  }
  thematicBreak(rest: string) {
    if (!/^[-*_]/.test(rest)) return false
    if (this.ruleStart === undefined) {
      // Every possible thematic break lies in the final run of one marker
      // and whitespace. Earlier list markers cannot start a break.
      let end = this.text.length
      while (end > 0 && /[ \t]/.test(this.text[end - 1]!)) end--
      const marker = this.text[end - 1]
      this.ruleStart = Infinity
      if (marker && /^[-*_]$/.test(marker)) {
        while (
          end > 0 &&
          (this.text[end - 1] === marker || /[ \t]/.test(this.text[end - 1]!))
        )
          end--
        this.ruleStart = end
      }
    }
    return this.next >= this.ruleStart && HR.test(rest)
  }
  consume(count: number) {
    while (count > 0) {
      const width =
        this.pending ||
        (this.text[this.pos] === '\t' ? 4 - (this.column % 4) : 1)
      if (!this.pending) this.pos++
      const used = Math.min(width, count)
      this.pending = width - used
      this.column += used
      count -= used
    }
  }
  rest() {
    return ' '.repeat(this.pending) + this.text.slice(this.pos)
  }
}

const FENCE = /^(`{3,})([^`]*)$|^(~{3,})(.*)$/s
const LIST = /^([-+*]|\d{1,9}[.)])(?=[ \t]|$)/
const ATX = /^(#{1,6})(?:[ \t]+(.*)|[ \t]*)$/s
const HR = /^(?:-(?:[ \t]*-){2,}|\*(?:[ \t]*\*){2,}|_(?:[ \t]*_){2,})[ \t]*$/
const SETEXT = /^(=+|-+)[ \t]*$/
const BLOCK_TAGS =
  /^(?:address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul)$/i
const COMPLETE_TAG = new RegExp('^(?:' + TAG.source + ')[ \\t]*$')
const HTML_CLOSE = [
  /$^/,
  /<\/(?:script|pre|style|textarea)>/i,
  /-->/,
  /\?>/,
  />/,
  /\]\]>/,
]
function htmlStart(text: string): number {
  if (/^<(?:script|pre|style|textarea)(?:[ \t]|>|$)/i.test(text)) return 1
  if (text.startsWith('<!--')) return 2
  if (text.startsWith('<?')) return 3
  if (/^<![A-Za-z]/.test(text)) return 4
  if (text.startsWith('<![CDATA[')) return 5
  const tag = /^<\/?([A-Za-z][A-Za-z0-9-]*)(?=[ \t>]|\/>|$)/.exec(text)
  if (tag && BLOCK_TAGS.test(tag[1]!)) return 6
  return !/^<(?:script|pre|style|textarea)(?=[ \t/>]|$)/i.test(text) &&
    COMPLETE_TAG.test(text)
    ? 7
    : 0
}

// Split before inline parsing. Escaped pipes are literal even in code spans.
function cells(line: string) {
  const values = trim(line).split(/(?<!\\)\|/)
  if (values[0] === '') values.shift()
  if (values.at(-1) === '') values.pop()
  return values.map(value => trim(value).replaceAll('\\|', '|'))
}

function blocks(source: string[], refs: Refs, opts: Opts): Block {
  const root: Block = {
    type: 'root',
    children: [],
    lines: [],
    start: 0,
    end: 0,
  }
  const stack = [root]
  let row = 0
  function finish() {
    const block = stack.pop()!
    if (block.type === 'code' && !block.fence) {
      while (block.lines.length > 0 && /^[ \t]*$/.test(block.lines.at(-1)!)) {
        block.lines.pop()
        block.end--
      }
    }
    if (block.type === 'blockquote')
      block.end = Math.max(block.end, block.children.at(-1)?.end ?? block.start)
    if (block.type === 'item' || block.type === 'list')
      block.end = block.children.at(-1)?.end ?? block.start
  }
  function closeTo(index: number) {
    while (stack.length > index + 1) finish()
  }
  function add(type: Block['type'], matched: number): Block {
    closeTo(matched)
    while (
      !['root', 'blockquote', 'item'].includes(stack.at(-1)!.type) &&
      !(type === 'item' && stack.at(-1)!.type === 'list')
    )
      finish()
    const block: Block = { type, children: [], lines: [], start: row, end: row }
    stack.at(-1)!.children.push(block)
    stack.push(block)
    return block
  }
  function references(block: Block) {
    const text = block.lines.join('\n')
    let pos = 0
    for (;;) {
      const ref = readReferenceDefinition(text, pos, opts)
      if (!ref) break
      const id = normalizeRefId(ref.id)
      const position = block.start
      if (!refs.has(id) || position < refs.get(id)!.position)
        refs.set(id, { ...ref, position })
      pos = ref.end
    }
    if (pos) {
      block.lines = pos === text.length ? [] : text.slice(pos).split('\n')
    }
  }
  const length = source.length - (source.at(-1) === '' ? 1 : 0)
  lines: for (row = 0; row < length; row++) {
    const cursor = new Line(source[row]!)
    const old = stack.at(-1)!
    let matched = 0
    if (
      row > 0 &&
      /^[ \t]*$/.test(source[row]!) &&
      /^[ \t]*$/.test(source[row - 1]!)
    ) {
      // The first blank line already closed unmatched containers. Further
      // blanks leave lists unchanged; code/HTML still retain their content.
      if (old.type === 'item' || old.type === 'list') continue
      if (stack.length > 2 && (old.type === 'code' || old.type === 'html')) {
        cursor.consume(cursor.scan().indent)
        matched = stack.length - 2
      }
    }
    for (let i = matched + 1; i < stack.length; i++) {
      const node = stack[i]!
      const { indent, rest, blank } = cursor.scan()
      if (node.type === 'blockquote') {
        if (indent >= 4 || rest[0] !== '>') break
        cursor.consume(indent + 1)
        if (/^[ \t]/.test(cursor.rest())) cursor.consume(1)
        node.end = row
      } else if (node.type === 'item') {
        if (blank && node.children.length > 0) cursor.consume(indent)
        else if (!blank && indent >= node.padding!)
          cursor.consume(node.padding!)
        else break
      } else if (node.type === 'paragraph' || (GFM && node.type === 'table')) {
        if (blank) break
      } else if (node.type === 'code') {
        if (node.fence) {
          if (
            indent < 4 &&
            rest[0] === node.fence[0] &&
            /^(`+|~+)[ \t]*$/.test(rest) &&
            rest.trim().length >= node.fence.length
          ) {
            node.end = row
            closeTo(i - 1)
            continue lines
          }
          cursor.consume(Math.min(indent, node.indent!))
        } else if (indent >= 4) cursor.consume(4)
        else if (blank) cursor.consume(indent)
        else break
        node.lines.push(cursor.rest())
        node.end = row
        continue lines
      } else if (node.type === 'html') {
        if (node.htmlKind! >= 6 && blank) break
        node.lines.push(cursor.rest())
        node.end = row
        if (node.close?.test(cursor.rest())) closeTo(i - 1)
        continue lines
      } else if (node.type !== 'list') break
      matched = i
    }
    let opened = false
    for (;;) {
      const { indent, rest, blank } = cursor.scan()
      const parent = stack[matched]!
      if (indent < 4 && rest[0] === '>') {
        add('blockquote', matched)
        matched = stack.length - 1
        opened = true
        cursor.consume(indent + 1)
        if (/^[ \t]/.test(cursor.rest())) cursor.consume(1)
        continue
      }
      const heading = indent < 4 ? ATX.exec(rest) : null
      if (heading) {
        const node = add('heading', matched)
        node.level = heading[1]!.length
        node.lines.push(trim(heading[2] ?? '').replace(/(?:^|[ \t])#+$/, ''))
        finish()
        continue lines
      }
      const fence = indent < 4 ? FENCE.exec(rest) : null
      if (fence) {
        const node = add('code', matched)
        node.fence = fence[1] ?? fence[3]!
        node.indent = indent
        node.lang = unescape(trim(fence[2] ?? fence[4]!), opts).split(
          /[ \t]+/,
          1
        )[0]
        continue lines
      }
      const html = indent < 4 && rest[0] === '<' ? htmlStart(rest) : 0
      if (
        html &&
        (html !== 7 ||
          (parent.type !== 'paragraph' &&
            !(
              matched < stack.length - 1 &&
              old.type === 'paragraph' &&
              !opened
            )))
      ) {
        const node = add('html', matched)
        node.htmlKind = html
        node.close = HTML_CLOSE[html]
        node.lines.push(cursor.rest())
        if (node.close?.test(cursor.rest())) finish()
        continue lines
      }
      const setext =
        indent < 4 && parent.type === 'paragraph' ? SETEXT.exec(rest) : null
      if (setext) {
        references(parent)
        if (parent.lines.length > 0) {
          parent.type = 'heading'
          parent.level = setext[1]![0] === '=' ? 1 : 2
          parent.end = row
          closeTo(matched - 1)
          continue lines
        }
      }
      if (
        GFM &&
        parent.type === 'paragraph' &&
        indent < 4 &&
        /^[-:| \t]+$/.test(rest) &&
        /[|:]/.test(rest)
      ) {
        const markers = cells(rest)
        const header = parent.lines.at(-1)!
        if (
          markers.length > 0 &&
          markers.every(cell => /^:?-+:?$/.test(cell)) &&
          cells(header).length === markers.length
        ) {
          // A table may interrupt a paragraph. Only its last line is the header.
          let table = parent
          if (parent.lines.length > 1) {
            parent.lines.pop()
            parent.end--
            table = add('table', matched)
            table.start--
            table.lines.push(header)
          }
          table.type = 'table'
          table.align = markers.map(cell =>
            cell.startsWith(':')
              ? cell.endsWith(':')
                ? 'center'
                : 'left'
              : cell.endsWith(':')
                ? 'right'
                : ''
          )
          table.end = row
          continue lines
        }
      }
      if (indent < 4 && cursor.thematicBreak(rest)) {
        add('hr', matched)
        finish()
        continue lines
      }
      const list = indent < 4 ? LIST.exec(rest) : null
      if (
        list &&
        (parent.type !== 'paragraph' ||
          ((!/^\d/.test(list[1]!) || Number.parseInt(list[1]!, 10) === 1) &&
            /[^ \t]/.test(rest.slice(list[1]!.length))))
      ) {
        const marker = list[1]!
        const style = marker.at(-1)!
        closeTo(matched)
        let node = stack.at(-1)!
        if (node.type !== 'list' || node.marker !== style) {
          node = add('list', stack.length - 1)
          node.marker = style
          node.ordered = marker.length > 1
          node.number = Number.parseInt(marker, 10)
        }
        cursor.consume(indent + marker.length)
        const spacing = cursor.scan()
        const padding = spacing.blank || spacing.indent > 4 ? 1 : spacing.indent
        cursor.consume(Math.min(padding, spacing.indent))
        const item = add('item', stack.length - 1)
        item.padding = indent + marker.length + padding
        matched = stack.length - 1
        opened = true
        continue
      }
      if (
        indent >= 4 &&
        !blank &&
        parent.type !== 'paragraph' &&
        !(old.type === 'paragraph' && !opened && matched < stack.length - 1)
      ) {
        const node = add('code', matched)
        cursor.consume(4)
        node.lines.push(cursor.rest())
        continue lines
      }
      if (
        !opened &&
        matched < stack.length - 1 &&
        old.type === 'paragraph' &&
        !blank
      ) {
        cursor.consume(indent)
        old.lines.push(cursor.rest())
        old.end = row
        continue lines
      }
      if (GFM && parent.type === 'table') {
        parent.lines.push(rest)
        parent.end = row
        continue lines
      }
      closeTo(matched)
      if (!blank) {
        const node =
          stack.at(-1)!.type === 'paragraph'
            ? stack.at(-1)!
            : add('paragraph', matched)
        cursor.consume(indent)
        node.lines.push(cursor.rest())
        node.end = row
      }
      break
    }
  }
  closeTo(0)
  // Resolve definitions in document order, before rendering any inline leaf.
  const pending = [...root.children].reverse()
  while (pending.length > 0) {
    const node = pending.pop()!
    if (node.type === 'paragraph') references(node)
    for (let i = node.children.length - 1; i >= 0; i--)
      pending.push(node.children[i]!)
  }
  return root
}

// Render with an explicit work stack as well: deeply nested containers do not
// consume the JavaScript call stack or copy every ancestor's accumulated HTML.
function render(root: Block, refs: Refs, opts: Opts): string {
  type Frame = { block: Block; tight?: boolean; last?: boolean }
  const work: (Frame | string)[] = [{ block: root }]
  const output: string[] = []
  const separated = (nodes: Block[]) =>
    nodes.some((node, i) => i > 0 && node.start > nodes[i - 1]!.end + 1)
  while (work.length > 0) {
    const frame = work.pop()!
    if (typeof frame === 'string') {
      output.push(frame)
      continue
    }
    const { block, tight, last } = frame
    const value = GFM && block.type === 'table' ? '' : block.lines.join('\n')
    let children = block.children
    let compact = false
    switch (block.type) {
      case 'root':
        break
      case 'paragraph':
        if (block.lines.length > 0) {
          const task = GFM && block.firstInItem && /^\[([xX\s])\]\s/.exec(value)
          const content = task
            ? `<input${/x/i.test(task[1]!) ? ' checked=""' : ''} disabled="" type="checkbox"> ` +
              inline(trim(value.slice(3)), refs, opts)
            : inline(trim(value), refs, opts)
          output.push(
            tight ? content + (last ? '' : '\n') : `<p>${content}</p>\n`
          )
        }
        break
      case 'heading':
        output.push(
          `<h${block.level}>${inline(trim(value), refs, opts)}</h${block.level}>\n`
        )
        break
      case 'hr':
        output.push('<hr />\n')
        break
      case 'html':
        output.push((GFM ? rawHtml(value) : value) + '\n')
        break
      case 'code':
        output.push(
          `<pre><code${block.lang ? ` class="language-${esc(block.lang)}"` : ''}>${esc(value)}${block.lines.length > 0 ? '\n' : ''}</code></pre>\n`
        )
        break
      case 'list': {
        compact =
          !separated(children) &&
          !children.some(item => separated(item.children))
        const tag = block.ordered ? 'ol' : 'ul'
        output.push(
          `<${tag}${block.ordered && block.number !== 1 ? ` start="${block.number}"` : ''}>\n`
        )
        work.push(`</${tag}>\n`)
        break
      }
      case 'item':
        children = children.filter(
          child => child.type !== 'paragraph' || child.lines.length > 0
        )
        if (GFM && children[0]?.type === 'paragraph')
          children[0].firstInItem = true
        compact = !!tight
        output.push(
          '<li>' +
            (children.length > 0 &&
            !(tight && children[0]!.type === 'paragraph')
              ? '\n'
              : '')
        )
        work.push('</li>\n')
        break
      case 'blockquote':
        output.push('<blockquote>\n')
        work.push('</blockquote>\n')
        break
      case 'table':
        if (GFM) {
          output.push('<table>\n<thead>\n')
          for (const [i, line] of block.lines.entries()) {
            const tag = i === 0 ? 'th' : 'td'
            if (i === 1) output.push('<tbody>\n')
            output.push('<tr>\n')
            const row = cells(line)
            for (const [j, align] of block.align!.entries()) {
              const attr = align ? ` align="${align}"` : ''
              const cell = row[j]
              output.push(
                `<${tag}${attr}>${cell ? inline(cell, refs, opts) : ''}</${tag}>\n`
              )
            }
            output.push('</tr>\n')
            if (i === 0) output.push('</thead>\n')
          }
          if (block.lines.length > 1) output.push('</tbody>\n')
          output.push('</table>\n')
        }
    }
    for (let i = children.length - 1; i >= 0; i--)
      work.push({
        block: children[i]!,
        tight: compact,
        last: i === children.length - 1,
      })
  }
  return output.join('')
}

export function barkdown(input: string, opts: Opts = {}): string {
  const refs: Refs = new Map()
  const lines = input
    .replace(/\r\n?/g, '\n')
    .replaceAll('\0', '\ufffd')
    .split('\n')
  return render(blocks(lines, refs, opts), refs, opts)
}
