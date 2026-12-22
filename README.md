# colorful-messages

- colorful-messages is a Claude Code mod that colors Claude's replies in the terminal

| Part of a reply | Look |
| --- | --- |
| Heading | bright magenta, bold |
| Bold text | bright red, bold |
| Inline code | bright green |
| Link | bright blue, underlined |
| Table header | bold |

- The colors come from the ANSI 16 palette of the terminal
- Inline code inside bold text takes the look of the bold text
- Code blocks, quotes and table bodies keep the look Claude Code gives them
- The saved conversation keeps the text Claude wrote

## Requirements

| Requirement | Needed for |
| --- | --- |
| [Claude Code](https://code.claude.com/docs), tested on 2.1.355 | everything |
| [just](https://github.com/casey/just) | development |

## Install

```bash
/plugin install colorful-messages --marketplace gitt510/colorful-messages
```

## Develop

```bash
just dev        # opens Claude Code with the mod loaded from this folder
just test
just validate
```

- A `just dev` session picks up saved changes to the mod
- `/reload-plugins` picks up a change the session missed
- `COLORS` in [`hooks/register.tsx`](hooks/register.tsx) sets the colors
