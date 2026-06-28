---
name: Metro static require for guarded native modules
description: Why guarded loading of optional native modules must use string-literal require, not require(variable)
---

Metro statically analyzes every `require(...)` call and **rejects `require(variable)`** ("Invalid call ... require(name)") at bundle time — even though TS typechecks fine. Web/typecheck pass but the Metro web/native bundle fails.

**Rule:** When lazily/guard-loading optional native modules (e.g. `react-native-health`, `react-native-health-connect`) so the app degrades on Expo Go/web, branch on the name and call `require("literal")` per module inside try/catch. Do not pass a dynamic module name into a single `require`.

**Why:** Metro's transform-worker only resolves literal require args; a variable arg throws during transformJS, breaking the whole bundle.

**How to apply:** A `loadModule(name)` helper must `if (name === "react-native-health") mod = require("react-native-health")` etc., not `require(name)`. typecheck alone will NOT catch this — verify the Metro bundle (restart the expo workflow and check logs for "Web Bundled" vs "Web Bundling failed").
