# Partner Dashboards: Time Range Filters, Export & Privacy Guards

## What & Why
The partner dashboard shows aggregate user health data but has no time-range filter (everything loads all-time), no export for offline reporting, and no server-side guard preventing small groups from leaking individual-level data — a GDPR risk.

## Done looks like
- **Time-range filter (#65):** a date-range picker (Letzte 7 Tage / 30 Tage / 90 Tage / Benutzerdefiniert) on each dashboard panel re-fetches the aggregated metrics for that window; the selected range persists per session.
- **Anonymised PDF/CSV export (#66):** a "Bericht exportieren" button generates an anonymised PDF (React-PDF or html-to-canvas) or a flat CSV of the visible aggregated panel; file is downloaded in the browser; no individual-level data included.
- **Small-group privacy guard (#67):** any aggregated metric with fewer than 10 participants is replaced by "Zu wenige Daten" (server-side, never sent to the client); a regression test sends a query for a group of 9 and asserts the response contains no numeric metric values.

## Out of scope
- Real-time streaming dashboard updates.
- Individual user data views (always aggregated).
- User-level GDPR export (health-coach app, not partner dashboard).

## Steps
1. **Time-range filter UI & API (#65)** — add a `DateRangePicker` component to the dashboard toolbar; pass `from`/`to` query params to the partner API; the api-server aggregation query respects the date range.
2. **Small-group guard — server + test (#67)** — add an `n < 10` check in the aggregation query that replaces values with `null`; the response schema marks suppressed fields; regression test confirms suppression for n=9.
3. **PDF/CSV export (#66)** — add an export button that serialises the currently displayed (already-aggregated, suppressed) data to a downloadable CSV; optionally wrap in a PDF cover page using the existing partner branding.

## Relevant files
- `artifacts/partner-dashboards/src/`
- `artifacts/api-server/src/routes/__tests__/partner-profile.test.ts`
