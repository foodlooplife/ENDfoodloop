---
name: Testing modules that import react-native
description: Why platform-free helpers must be split into their own file to be unit-testable
---

A lib module that does `import { Platform } from "react-native"` (or any RN
package) cannot be loaded by `node --import tsx --test` — esbuild throws a
`TransformError` trying to transform react-native's Flow-typed source.

**Why:** the test runner transpiles the whole import graph; react-native is not
transpilable by esbuild/tsx.

**How to apply:** keep the pure logic (parsing, formatting, string building,
German copy, date math) in a sibling `*Utils.ts` with NO react-native import,
and have the platform module re-export from it. Tests import the Utils file
directly. This mirrors the calendar split (`lib/calendar.ts` →
`lib/calendarUtils.ts`). Don't try to mock react-native in the test runner.
