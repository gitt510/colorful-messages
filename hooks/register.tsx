import type { Register } from 'claude-code'

import { type Inline, parseBlocks, parseInline } from './parse'

// ANSI 16 by palette index, so the terminal's theme picks the shades. A name
// such as 'magenta' is drawn in a fixed RGB instead.
const COLORS = {
  heading: 'ansi256(13)', // bright magenta
  strong: 'ansi256(9)', // bright red
  code: 'ansi256(10)', // bright green
  link: 'ansi256(12)', // bright blue
} as const

export const register: Register = on => {
  on('ui.render', { component: 'AssistantMessage' }, ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.isSummary) return next(e)

    const blocks = parseBlocks(e.props.text)
    if (blocks.every(b => b.kind === 'native' || b.kind === 'blank')) return next(e)

    const { Box, Text, Link, Markdown } = $.ui.resolve(e)

    // Code inside bold takes the bold color, so a bold label stays one color.
    const draw = (nodes: Inline[], inStrong = false): (string | ReturnType<typeof h>)[] =>
      nodes.map(node => {
        switch (node.kind) {
          case 'text':
            return node.text
          case 'code':
            return inStrong ? node.text : <Text color={COLORS.code}>{node.text}</Text>
          case 'strong':
            return <Text color={COLORS.strong} weight="bold">{draw(node.children, true)}</Text>
          case 'em':
            return <Text italic>{draw(node.children, inStrong)}</Text>
          case 'link': {
            const label = <Text color={COLORS.link} underline>{draw(node.children, inStrong)}</Text>
            // A path is no address the terminal can open, so show it instead.
            return /^[a-z][a-z\d+.-]*:/i.test(node.href)
              ? <Link href={node.href}>{label}</Link>
              : <Text>{label} ({node.href})</Text>
          }
        }
      })

    // This tree replaces the whole row, its bullet and top margin included.
    return (
      <Box flexDirection="row" marginTop={1}>
        <Box width={2} flexShrink={0}>
          <Text>{e.props.isFirstOfReply ? '⏺' : ' '}</Text>
        </Box>
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          {blocks.map(block => {
            switch (block.kind) {
              case 'blank':
                return <Text> </Text>
              case 'native':
                return <Box marginLeft={block.indent}><Markdown text={block.text} /></Box>
              case 'table':
                return <Markdown text={block.text} />
              case 'heading':
                return <Text color={COLORS.heading} weight="bold">{draw(parseInline(block.text))}</Text>
              case 'paragraph':
                return <Text>{draw(parseInline(block.text))}</Text>
              case 'item':
                return (
                  <Box flexDirection="row" marginLeft={block.indent}>
                    <Box width={Math.max(2, block.marker.length + 1)} flexShrink={0}>
                      <Text>{block.marker || ' '}</Text>
                    </Box>
                    <Box flexGrow={1} flexShrink={1}>
                      <Text>{draw(parseInline(block.text))}</Text>
                    </Box>
                  </Box>
                )
            }
          })}
        </Box>
      </Box>
    )
  })
}
