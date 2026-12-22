export type Block =
  | { kind: 'native'; text: string; indent: number }
  | { kind: 'heading' | 'paragraph' | 'table'; text: string }
  | { kind: 'item'; text: string; marker: string; indent: number }
  | { kind: 'blank' }

export type Inline =
  | { kind: 'text' | 'code'; text: string }
  | { kind: 'strong' | 'em'; children: Inline[] }
  | { kind: 'link'; href: string; children: Inline[] }

const FENCE = /^(\s*)(`{3,}|~{3,})/
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/
const HEADING = /^#{1,6}\s+(.*?)(?:\s+#+)?\s*$/
const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/
// Quotes, HTML, images and entities stay with Claude Code's own renderer.
const NATIVE = /^\s*>|^ {4,}\S|<\/?[a-z!][^>]*>|!\[|&#?\w+;/i

const withoutCode = (line: string) => line.replace(/(`+).+?\1/g, '')
const isTable = (lines: string[], i: number) =>
  lines[i]!.includes('|') && (lines[i + 1]?.includes('|') ?? false) && TABLE_RULE.test(lines[i + 1]!)

/** Bold each header cell, leaving the table itself to Claude Code. */
const boldHeader = (row: string) =>
  row
    .split(/(?<!\\)(\|)/)
    .map(cell => (/^\s*$|^\|$|\*\*/.test(cell) ? cell : cell.replace(/^(\s*)(.*?)(\s*)$/, '$1**$2**$3')))
    .join('')

/** Split a reply into blocks to color and blocks to leave to Claude Code. */
export function parseBlocks(source: string): Block[] {
  const lines = source.split('\n')
  const blocks: Block[] = []
  const native = (text: string[], indent = 0) => {
    const last = blocks.at(-1)
    if (last?.kind === 'native' && last.indent === indent) last.text += `\n${text.join('\n')}`
    else blocks.push({ kind: 'native', text: text.join('\n'), indent })
  }

  let i = 0
  while (i < lines.length) {
    const line = lines[i]!

    if (line.trim() === '') {
      if (blocks.length > 0 && blocks.at(-1)!.kind !== 'blank') blocks.push({ kind: 'blank' })
      i++
      continue
    }

    const fence = FENCE.exec(line)
    if (fence) {
      const [, pad = '', mark = ''] = fence
      const close = new RegExp(`^\\s*${mark[0]}{${mark.length},}\\s*$`)
      let end = i + 1
      while (end < lines.length && !close.test(lines[end]!)) end++
      const body = lines.slice(i, end + 1)
      native(body.map(l => (l.startsWith(pad) ? l.slice(pad.length) : l)), pad.length)
      i = end + 1
      continue
    }

    if (isTable(lines, i)) {
      let end = i + 2
      while (end < lines.length && lines[end]!.includes('|')) end++
      blocks.push({ kind: 'table', text: [boldHeader(line), ...lines.slice(i + 1, end)].join('\n') })
      i = end
      continue
    }

    const heading = HEADING.exec(line)
    if (heading) {
      blocks.push({ kind: 'heading', text: heading[1]! })
      i++
      continue
    }

    const item = RULE.test(line) ? null : ITEM.exec(line)
    if (item) {
      const [, pad = '', bullet = '', text = ''] = item
      blocks.push({ kind: 'item', text, marker: /\d/.test(bullet) ? bullet : '•', indent: pad.length })
      i++
      continue
    }

    const last = blocks.at(-1)
    if (last?.kind === 'item' || last?.kind === 'paragraph') {
      last.text += `\n${line.trim()}`
    } else if (last?.kind === 'blank' && /^\s/.test(line) && blocks.at(-2)?.kind === 'item') {
      // A second paragraph of a list item lines up under the item's text.
      blocks.push({ kind: 'item', text: line.trim(), marker: '', indent: Math.max(0, line.search(/\S/) - 2) })
    } else if (RULE.test(line) || NATIVE.test(withoutCode(line))) {
      native([line])
    } else {
      blocks.push({ kind: 'paragraph', text: line.trim() })
    }
    i++
  }

  while (blocks.at(-1)?.kind === 'blank') blocks.pop()
  return blocks
}

// Code comes first, so that marks inside it stay as written.
const INLINE = new RegExp(
  [
    /(?<esc>\\[\\`*_{}[\]()#+\-.!|~<>])/,
    /(?<!`)(?<tick>`+)(?!`)(?<code>[\s\S]+?)(?<!`)\k<tick>(?!`)/,
    /\*\*(?=\S)(?<strong>(?:`[^`]*`|[^`])+?)(?<=\S)\*\*(?!\*)/,
    /(?<![*\w])\*(?=[^\s*])(?<em>[^*\n]+?)(?<=\S)\*(?![*\w])/,
    /(?<!\w)_(?=[^\s_])(?<under>[^_\n]+?)(?<=\S)_(?!\w)/,
    /\[(?<label>(?:`[^`]*`|[^\]`])+)\]\((?<href>[^()\s]*(?:\([^()\s]*\)[^()\s]*)*)\)/,
    /(?<url>https?:\/\/[\w\-.~:/?#@!$&'*+,;=%]*[\w\-~/#=&%+])/,
  ]
    .map(r => r.source)
    .join('|'),
  'g',
)

export function parseInline(source: string): Inline[] {
  const out: Inline[] = []
  const text = (t: string) => {
    if (!t) return
    const last = out.at(-1)
    if (last?.kind === 'text') last.text += t
    else out.push({ kind: 'text', text: t })
  }

  let at = 0
  for (const m of source.matchAll(INLINE)) {
    const g = m.groups!
    text(source.slice(at, m.index))
    at = m.index + m[0].length

    if (g.esc) text(g.esc.slice(1))
    else if (g.code !== undefined) out.push({ kind: 'code', text: g.code.replace(/^ (.*\S.*) $/s, '$1') })
    else if (g.strong !== undefined) out.push({ kind: 'strong', children: parseInline(g.strong) })
    else if (g.em !== undefined || g.under !== undefined) out.push({ kind: 'em', children: parseInline((g.em ?? g.under)!) })
    else if (g.label !== undefined) out.push({ kind: 'link', href: g.href ?? '', children: parseInline(g.label) })
    else if (g.url) out.push({ kind: 'link', href: g.url, children: [{ kind: 'text', text: g.url }] })
  }
  text(source.slice(at))
  return out
}
