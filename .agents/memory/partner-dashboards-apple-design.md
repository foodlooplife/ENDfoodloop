---
name: partner-dashboards Apple-style design tokens
description: Monochrome Apple-style visual language for artifacts/partner-dashboards — where tokens live, where color exceptions do NOT apply, and an SVG-logo gotcha.
---

partner-dashboards (FoodLoop Partner) uses a strictly monochrome Apple-style visual language, distinct from the health-coach app's own monochrome rules. No accent colors anywhere — including semantic status colors (pending/confirmed/error states must be expressed via shade/weight/icon, not hue).

**Why:** the brief calls for a single grayscale visual language across the whole B2B surface; introducing "harmless" status colors (amber pending, green confirmed, red error) reintroduces exactly the color leakage the design is meant to eliminate, and is easy to miss because each instance looks locally reasonable.

**How to apply:** dashboard/status/error UI in this artifact should differentiate states with weight, fill vs outline, or icon shape — never a new hue. Reuse the existing shared radius/shadow/loader tokens and brand components rather than inventing new ones per screen.

**SVG logo gotcha:** a shared logo/icon component that needs to inherit the surrounding text color (e.g. `text-white` on a dark hero vs `text-foreground` elsewhere) must render inline SVG (JSX), not `<img src="logo.svg">`. An externally-referenced SVG file is loaded in its own document context, so `currentColor` inside it resolves independently of the parent page's CSS — `text-white` on the `<img>` tag has no effect, silently producing an invisible (wrong-color) logo on non-default backgrounds. Typecheck/build cannot catch this; only a screenshot on a non-default background surfaces it.
