#!/usr/bin/env node
// Guard against importing native/runtime modules that are not part of the
// app's dependency set. The GPS run screen once crashed because it imported
// `react-native-maps`, a native module that is not compiled into the dev
// build and is against project policy (maps are served as static images via a
// server proxy instead). TypeScript does NOT catch this — the import resolves
// to ambient types — so it slipped through and reached users.
//
// This script scans the app source for every bare module import and fails if a
// package is imported that is neither declared in package.json nor a Node
// builtin. A missing native module (like react-native-maps) would surface here
// instantly, before an EAS build or a user ever sees it.
//
// Run via `pnpm --filter @workspace/health-coach run check:native-imports`.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(__dirname, "..");

// Packages that are explicitly forbidden by project policy, with a custom hint.
// Even if someone (re-)adds them to package.json, importing them is a mistake.
const FORBIDDEN = {
  "react-native-maps":
    "Project policy: maps are rendered as static images via the server proxy " +
    "(see google-maps-proxy). react-native-maps does not compile into the dev " +
    "build and crashes the GPS run screen. Use components/RunMapView instead.",
};

// Directories to scan for source files.
const SCAN_DIRS = ["app", "components", "lib", "hooks", "context", "constants"];

// Directories to never descend into.
const IGNORE_DIRS = new Set([
  "node_modules",
  ".expo",
  ".git",
  "plugins",
  "targets",
  "modules",
  "dist",
  "build",
]);

const SOURCE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs)$/;

const pkg = JSON.parse(readFileSync(join(appRoot, "package.json"), "utf8"));
const declared = new Set([
  ...Object.keys(pkg.dependencies ?? {}),
  ...Object.keys(pkg.devDependencies ?? {}),
  ...Object.keys(pkg.peerDependencies ?? {}),
]);

const builtins = new Set([
  ...builtinModules,
  ...builtinModules.map((m) => `node:${m}`),
]);

/** Extract the package root from an import specifier (handles scopes/subpaths). */
function packageRoot(spec) {
  if (spec.startsWith("@")) {
    const parts = spec.split("/");
    return parts.slice(0, 2).join("/");
  }
  return spec.split("/")[0];
}

/** True for specifiers that are not external npm packages. */
function isLocal(spec) {
  return (
    spec.startsWith(".") ||
    spec.startsWith("/") ||
    spec.startsWith("@/") || // tsconfig path alias → ./*
    spec.startsWith("node:")
  );
}

const IMPORT_RE =
  /(?:import\s[^'"]*?from\s*|import\s*|export\s[^'"]*?from\s*|require\s*\(\s*|import\s*\(\s*)['"]([^'"]+)['"]/g;

function* walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (IGNORE_DIRS.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      yield* walk(full);
    } else if (SOURCE_EXT.test(name)) {
      yield full;
    }
  }
}

const violations = [];

for (const dirName of SCAN_DIRS) {
  const dir = join(appRoot, dirName);
  for (const file of walk(dir)) {
    const code = readFileSync(file, "utf8");
    let match;
    IMPORT_RE.lastIndex = 0;
    while ((match = IMPORT_RE.exec(code)) !== null) {
      const spec = match[1];
      if (isLocal(spec)) continue;
      const root = packageRoot(spec);

      if (FORBIDDEN[root]) {
        violations.push({
          file,
          spec,
          reason: FORBIDDEN[root],
        });
        continue;
      }

      if (builtins.has(root) || builtins.has(spec)) continue;
      if (declared.has(root)) continue;

      violations.push({
        file,
        spec,
        reason:
          `"${root}" is not declared in artifacts/health-coach/package.json. ` +
          "A native module that isn't part of the build will crash at runtime " +
          "(TypeScript can't catch this). Add it as a dependency or remove the import.",
      });
    }
  }
}

if (violations.length > 0) {
  console.error("\n\u2717 Forbidden / undeclared native-module imports found:\n");
  for (const v of violations) {
    const rel = v.file.slice(appRoot.length + 1);
    console.error(`  ${rel}`);
    console.error(`    imports "${v.spec}"`);
    console.error(`    ${v.reason}\n`);
  }
  console.error(
    `${violations.length} violation(s). The GPS run crash was caused by exactly ` +
      "this class of import. Fix the above before shipping.\n",
  );
  process.exit(1);
}

console.log(
  "\u2713 No forbidden or undeclared native-module imports in app source.",
);
