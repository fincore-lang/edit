# fincore-edit

A modern, zero-GC, zero-libc terminal text editor written in 100% pure [FinCore](https://github.com/fincore-lang/fincore) — inspired by `antirez/kilo`, redesigned with modern editor architecture and CUA ergonomics.

- **Single ~292 KB static ELF64 binary** — zero libc, zero ncurses, zero `termios.h`, zero hidden heap allocations
- **First-class FinCore IDE support:** built-in zero-libc `finc lsp` JSON-RPC client (live diagnostics with gutter `E`/`W` markers & underlines, floating TrueColor hover popup, go-to-definition) + rich FinCore syntax highlighting (keywords, types, capabilities, builtins, function calls, multi-line comments)
- **Deterministic memory:** one boot-time demand-paged `Mem.Reserve` virtual slab (8 MiB Gap Buffer + 4 MiB Undo/Redo log + 1 MiB Clipboard + 512 KiB ANSI frame buffer)
- **Provably total pure core:** `buffer`, `syntax`, `input`, and `render` are `pure` (Layer-2 Total — compile-time proven terminating, zero syscalls, zero `Unsafe`)

## Why it improves on `kilo`

| Capability | `antirez/kilo` (C) | `fincore-edit` (FinCore) |
|---|---|---|
| Buffer structure | `malloc`/`realloc` per line | Gap Buffer over single `Mem.Reserve` slab (O(1) typing) |
| Undo / Redo | None | Lossless coalesced Undo/Redo (`Ctrl+Z` / `Ctrl+Y`) with save-point tracking |
| Unicode / UTF-8 | Raw bytes (breaks Cyrillic/wide chars) | UTF-8 codepoint navigation, display width, and tab alignment |
| Syntax highlighting | C only | Multi-language TrueColor (`.fc` with builtins/calls, C/C++, Go, Rust, Python, JSON, Markdown, Shell) with multi-line `/* ... */` |
| LSP / Diagnostics | None | Built-in zero-libc `finc lsp` client: live diagnostics, floating Hover (`Alt+K`), Go to Definition (`F12` / `Alt+G`), Jump Diagnostics (`Alt+N`/`Alt+P`) |
| Rendering | Multiple writes per frame | Single-write synchronized output (`\x1b[?2026h`..`\x1b[?2026l`), Catppuccin Mocha TrueColor, line-number gutter |
| Editing ergonomics | Basic arrows + find | Auto-indent, smart Home, bracket matching, `Shift`/`Ctrl` selection, `Ctrl+D` duplicate, `Alt+Up/Down` move line, `Ctrl+G` goto line |
| Clipboard & Paste | None | Internal clipboard + **OSC 52** system clipboard sync + **Bracketed Paste** (`\x1b[200~`) |
| Mouse | None | SGR 1006 click, drag-to-select, wheel scroll |
| File save safety | Direct `O_TRUNC` overwrite | Crash-safe atomic save (`write` temp + `fdatasync` + `rename`) |
| Terminal safety | Manual `atexit` | Lexical `defer tty.Restore(sys)` guarantees clean TTY restoration |

## Build & Run

```bash
finc build --deny-warnings -o edit .
./edit main.fc
./edit main.fc:42
```

## Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+S` | Atomic save (`fdatasync` + `rename`, prompts filename if unnamed) |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo (also `Ctrl+Shift+Z`) |
| `Ctrl+F` | Live incremental search (`Enter`/`Down` next, `Up` prev, `Esc` done) |
| `Ctrl+G` | Go to line |
| `Alt+K` | LSP Hover popup (FinCore type, effects & signature at cursor) |
| `F12` / `Alt+G` | LSP Go to Definition (jumps across files & packages!) |
| `Alt+Left` / `Ctrl+O` | Jump back to previous file & cursor position |
| `Alt+N` / `Alt+P` | Jump to Next / Previous LSP diagnostic |
| `Ctrl+C` / `Ctrl+X` / `Ctrl+V` | Copy / Cut (selection or current line) / Paste (+ OSC 52 sync) |
| `Ctrl+A` | Select all |
| `Ctrl+D` / `Ctrl+K` | Duplicate line / Delete line |
| `Alt+Up` / `Alt+Down` | Move current line up / down |
| `Shift+Arrows` / `Ctrl+Arrows` | Extend selection / Jump by word |
| `Home` / `End` | Smart Home (indent ↔ col 0) / End (`Ctrl+Home`/`End` = file bounds) |
| `Tab` / `Shift+Tab` | Indent / Unindent |
| `Mouse` | Click cursor, drag select, wheel scroll |
| `Ctrl+Q` | Quit (warns once on unsaved changes) |

## Tests

```bash
finc test -v ./buffer ./syntax ./input ./lsp .
```
