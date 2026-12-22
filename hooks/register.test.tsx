import { expect, test } from 'claude-code/testing'

import { parseBlocks, parseInline } from './parse'

const row = (text: string) =>
  ({
    plugin: 'colorful-messages',
    component: 'AssistantMessage',
    requestId: 'reply',
    props: { text, isFirstOfReply: true },
  }) as const

test('headings, bold, code and links are colored', async $ => {
  const ui = await $.ui.mount({ ...row('## 見出し\n\n**太字**と `code` と [label](https://example.com)'), surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /^見出し$/ }))?.props.color).toBe('ansi256(13)')
  expect((await ui.find({ type: 'Text', text: /^太字$/ }))?.props.color).toBe('ansi256(9)')
  expect((await ui.find({ type: 'Text', text: /^code$/ }))?.props.color).toBe('ansi256(10)')
  expect((await ui.find({ type: 'Text', text: /^label$/ }))?.props.color).toBe('ansi256(12)')
  await ui.unmount()
})

test('a table gets a bold header, and a fence is left whole', () => {
  const table = '| a | b |\n|---|---|\n| **x** | `y` |'
  const fence = '```md\n**raw**\n\n- raw\n```'
  expect(parseBlocks(`前文\n${table}\n\n${fence}`)).toEqual([
    { kind: 'paragraph', text: '前文' },
    { kind: 'table', text: table.replace('| a | b |', '| **a** | **b** |') },
    { kind: 'blank' },
    { kind: 'native', text: fence, indent: 0 },
  ])
})

test('list items keep their markers, nesting and wrapped lines', () => {
  expect(parseBlocks('1. one\n   more\n   - two')).toEqual([
    { kind: 'item', text: 'one\nmore', marker: '1.', indent: 0 },
    { kind: 'item', text: 'two', marker: '•', indent: 3 },
  ])
})

test('marks inside code stay as written', () => {
  expect(parseInline('`**x**` と `` `y` ``')).toEqual([
    { kind: 'code', text: '**x**' },
    { kind: 'text', text: ' と ' },
    { kind: 'code', text: '`y`' },
  ])
})

test('code inside bold takes the bold color', async $ => {
  const ui = await $.ui.mount({ ...row('**a `b`** と `c`'), surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /^b$/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /^a b$/ }))?.props.color).toBe('ansi256(9)')
  expect((await ui.find({ type: 'Text', text: /^c$/ }))?.props.color).toBe('ansi256(10)')
  await ui.unmount()
})

test('bold may hold code, and plain marks are left alone', () => {
  expect(parseInline('**a `b`**')).toEqual([
    { kind: 'strong', children: [{ kind: 'text', text: 'a ' }, { kind: 'code', text: 'b' }] },
  ])
  expect(parseInline('snake_case_name 2 * 3 * 4')).toEqual([{ kind: 'text', text: 'snake_case_name 2 * 3 * 4' }])
})

test('a URL ends before Japanese punctuation', () => {
  expect(parseInline('https://example.com/a。次')).toEqual([
    { kind: 'link', href: 'https://example.com/a', children: [{ kind: 'text', text: 'https://example.com/a' }] },
    { kind: 'text', text: '。次' },
  ])
})
