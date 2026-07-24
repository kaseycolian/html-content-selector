# Theme Service

This app's theming comes from the shared **theme-service** — currently on version `0.2.0`.
The files in this folder are vendored copies of the source of truth; do not hand-edit generated
token files, and do not hardcode colors — consume the theme tokens (`var(--…)`).

## For agents working in this repo
This repo **already uses the theme-service** (see History below). Use the **theme-service skill**
(or its `AGENTS.md`) for any theme work here — don't improvise, and don't re-apply from scratch.
- Update to latest:  "Update this repo to the latest theme-service version."
- Add/change themes:  see the theme-service repo's `CREATING-THEMES.md`.
Rules: keep WCAG AA 2.2 · default theme is Rink Classic · the selector uses the **external**
`theme-init.js` / `theme-select.js` (never inline scripts — MV3/strict CSP blocks them).

## Applied configuration (current decisions on record)
- Component styling: `colors-only` (popup.css maps the app's original vars to the theme tokens; the
  extension keeps its own component styling). The `fx-grid` class is on `#preview` so with-background
  themes show the checkerboard backdrop (it auto-hides on "(No Background)" themes via `--fx-grid-opacity: 0`).
- Fonts: `kept app fonts` (system-ui / Trebuchet-style stack unchanged)
- Selector: `theme-service selector` — placement: header title bar, top-right (`<select data-theme-select>`)
- Existing themes: `none` (was a single hardcoded theme before)

## History
<!-- Append one entry per apply/update. Most recent last. Never edit past entries. -->
- `2026-07-23` — Applied theme-service `v0.1.1`. Colors-only: aliased popup.css vars to the theme
  tokens (`--neon-*`→`--accent-*`, `--muted`→`--text-muted`) and swapped hardcoded hexes/rgba glows to
  tokens / `color-mix(currentColor …)`. Added the external theme picker (`theme-init.js` /
  `theme-select.js`) in the header. Kept the app's fonts and component styling. (10 themes.)
- `2026-07-23` — Renamed the extension "Page to Markdown" → "HTML Content Selector" (manifest, popup
  header/title, README). No theme changes.
- `2026-07-23` — Updated to theme-service `v0.2.0`. Re-vendored theme files; the picker now offers 16
  themes including the "(No Background)" variants, and the faithful dark themes use a more pronounced
  grid (`--fx-grid-opacity`). Additive token change → no popup.css edits needed; decisions unchanged.
- `2026-07-23` — Enabled the retro grid backdrop: added `class="fx-grid"` to `#preview` so the
  with-background themes actually render the checkerboard (previously nothing carried `.fx-grid`, so it
  never showed). Auto-hides on "(No Background)" themes. Markup-only; no functional change.
