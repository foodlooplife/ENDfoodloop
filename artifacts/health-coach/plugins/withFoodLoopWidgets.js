// CommonJS entry point for the withFoodLoopWidgets Expo config plugin.
// Expo's plugin resolver (Node.js require) cannot load .ts files directly —
// this .js bridge registers tsx so that the TypeScript source and all of its
// TypeScript sub-plugin imports resolve correctly.
require("tsx/cjs");
module.exports = require("./withFoodLoopWidgets.ts").default;
