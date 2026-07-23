# HTML Content Selector

Chrome extension that extracts the rendered content of the current page — preserving visual hierarchy (headings, links, tables, code blocks, images) — and gives you:

- **Copy for Docs**: puts *both* rich text and markdown on the clipboard. Paste into Google Docs with plain `Ctrl+V` and you get real headings, bold, links, and tables. Paste into a plain-text editor and you get markdown.
- **Download .md**: saves the page as a markdown file named `<page-title>-<date>.md`.

Extraction defaults to **Main content** (Reader-Mode style via Mozilla Readability — skips navigation, ads, sidebars, footers) with a **Full page** toggle that captures everything visible on the page. An independent **Include hidden** checkbox additionally captures content that is in the DOM but not currently displayed — hover tooltips and dropdowns, collapsed accordions, inactive tab panels — in either mode. Every capture is prefixed with the page title, source URL, and capture date.

## Build

```sh
npm install
npm run build      # bundles to dist/
npm run watch      # rebuild on save
npm run typecheck  # tsc --noEmit
```

## Install in Chrome

1. Run `npm run build`.
2. Open `chrome://extensions`, enable **Developer mode** (top right).
3. Click **Load unpacked** and select the `dist/` folder.
4. Pin the "HTML Content Selector" icon, open any article, click it, and hit **Copy for Docs**.

After editing source files, run `npm run build` again and click the refresh icon on the extension card.

## How it works

- `src/content/extract.ts` — injected on demand into the active tab (`activeTab` + `scripting`, no broad host permissions). Runs Readability for main-content mode, or a visible-nodes-only DOM clone for full-page mode; absolutizes relative links/images.
- `src/popup/popup.ts` — converts the extracted HTML to markdown with Turndown (+ GFM tables/strikethrough), renders a sanitized preview, and handles clipboard/download.
- `build.mjs` — esbuild bundles both entries as classic scripts (IIFE) into `dist/` and copies static assets.

## Limitations

- Can't run on browser-internal pages (`chrome://`), the Chrome Web Store, or the built-in PDF viewer.
- Images are captured as links to the original URL, not embedded files.
- **Include hidden** captures content that already exists in the DOM but is hidden by CSS. Content that a script *creates* only when you hover (rather than un-hides) doesn't exist until the hover happens, so it can't be captured.
