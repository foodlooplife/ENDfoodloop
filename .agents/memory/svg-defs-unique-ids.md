---
name: SVG Defs ids must be instance-unique
description: react-native-svg Defs (ClipPath/Gradient) ids are global; reuse across concurrent instances causes cross-binding bugs, esp. on web.
---

# SVG Defs ids must be instance-unique

Any reusable react-native-svg component that declares `<Defs>` with `<ClipPath>`,
`<LinearGradient>`, `<RadialGradient>` etc. must generate **instance-unique ids**
(e.g. `React.useId()` stripped to alphanumerics, used as a suffix), not hardcoded
string ids.

**Why:** On web, react-native-svg renders real DOM `<defs>` whose `id`s share one
document namespace. If two instances of the same component mount concurrently
(common during screen transitions where the old + new screen coexist), the second
instance's `url(#orbClip)` can bind to the first instance's clip/gradient — causing
clipping to the wrong rect or the wrong fill. Native is usually fine, but web breaks
silently. Typecheck and a clean Metro bundle will NOT catch this.

**How to apply:** When building/reviewing any shared SVG component (ScoreRing's
Liquid Orb, charts, sparklines), check that every `id=` in `<Defs>` and every
`url(#…)`/`clipPath` reference is derived from a per-instance unique prefix.
