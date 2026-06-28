---
name: German typographic quotes inside JS/TS string literals
description: Why German „…" copy breaks JS string literals and how to write it safely.
---

German UI copy uses „ (U+201E, opening) and " (U+201C, closing) quotation marks. The trap: writing the *closing* quote as an ASCII `"` inside a double-quoted JS/TS string literal terminates the string early → "unterminated string" / cascading parse errors.

**Rule:** inside string literals, use the real Unicode curly quotes — opening `„` (U+201E) and closing `"` (U+201C) — never ASCII `"` for the German closing quote. (Or wrap the literal in backticks/single quotes.)

**Tooling note:** `python3` is NOT available in this repl; use `node` for any one-off script that rewrites files (e.g. fixing straight→curly quotes).
