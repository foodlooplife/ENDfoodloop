// CommonJS entry point for the withSpmNilFix Expo config plugin.
// Expo's plugin resolver (Node.js require) cannot load .ts files directly —
// this .js bridge registers tsx so that the TypeScript source resolves correctly.
require("tsx/cjs");
module.exports = require("./withSpmNilFix.ts").default;
