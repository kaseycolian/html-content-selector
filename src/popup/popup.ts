import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";
import type { ExtractMode, ExtractResult } from "../types";

const previewEl = document.getElementById("preview") as HTMLElement;
const noticeEl = document.getElementById("notice") as HTMLElement;
const statusEl = document.getElementById("status") as HTMLElement;
const copyBtn = document.getElementById("copy") as HTMLButtonElement;
const downloadBtn = document.getElementById("download") as HTMLButtonElement;
const modeInputs = document.querySelectorAll<HTMLInputElement>('input[name="mode"]');
const hiddenToggle = document.getElementById("hidden-toggle") as HTMLInputElement;

interface Output {
  markdown: string;
  richHtml: string;
  title: string;
}

let tabId: number | null = null;
let current: Output | null = null;

function setStatus(msg: string, kind: "info" | "error" | "success" = "info"): void {
  statusEl.textContent = msg;
  statusEl.className = kind === "info" ? "" : kind;
}

function setNotice(msg: string | null): void {
  noticeEl.hidden = msg === null;
  noticeEl.textContent = msg ?? "";
}

function selectedMode(): ExtractMode {
  for (const input of modeInputs) {
    if (input.checked) return input.value as ExtractMode;
  }
  return "article";
}

function isScriptable(url: string): boolean {
  return /^(https?|file):/i.test(url) && !url.startsWith("https://chromewebstore.google.com");
}

async function ensureInjected(id: number): Promise<void> {
  const [probe] = await chrome.scripting.executeScript({
    target: { tabId: id },
    func: () => typeof window.__pageMdExtract === "function",
  });
  if (!probe?.result) {
    await chrome.scripting.executeScript({
      target: { tabId: id },
      files: ["content/extract.js"],
    });
  }
}

async function runExtract(
  id: number,
  mode: ExtractMode,
  includeHidden: boolean,
): Promise<ExtractResult> {
  await ensureInjected(id);
  const [res] = await chrome.scripting.executeScript({
    target: { tabId: id },
    func: (m, h) => window.__pageMdExtract!(m as ExtractMode, h as boolean),
    args: [mode, includeHidden],
  });
  const result = res?.result as ExtractResult | undefined;
  if (!result || typeof result.html !== "string") {
    throw new Error("Extraction returned no content");
  }
  return result;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function convert(data: ExtractResult): Output {
  const turndown = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
    hr: "---",
    emDelimiter: "*",
  });
  gfm(turndown);
  turndown.remove(["script", "style"]);

  const date = new Date().toISOString().slice(0, 10);
  const bodyMd = turndown.turndown(data.html);
  const markdown = `# ${data.title}\n\n> Source: <${data.url}>\n> Captured: ${date}\n\n---\n\n${bodyMd}\n`;
  const richHtml =
    `<h1>${escapeHtml(data.title)}</h1>` +
    `<p><a href="${escapeHtml(data.url)}">${escapeHtml(data.url)}</a> — captured ${date}</p>` +
    `<hr>` +
    data.html;
  return { markdown, richHtml, title: data.title };
}

// The extractor already strips scripts; this guards the popup's own DOM
// against inline handlers and javascript: URLs in hostile page markup.
function sanitizeForPreview(html: string): DocumentFragment {
  const template = document.createElement("template");
  template.innerHTML = html;
  template.content.querySelectorAll("script, style").forEach((el) => el.remove());
  for (const el of template.content.querySelectorAll("*")) {
    for (const attr of Array.from(el.attributes)) {
      const isEventHandler = /^on/i.test(attr.name);
      const isJsUrl =
        (attr.name === "href" || attr.name === "src") && /^\s*javascript:/i.test(attr.value);
      if (isEventHandler || isJsUrl) el.removeAttribute(attr.name);
    }
  }
  return template.content;
}

function renderPreview(html: string): void {
  previewEl.classList.remove("empty");
  previewEl.replaceChildren(sanitizeForPreview(html));
  previewEl.scrollTop = 0;
}

function showBlocked(message: string): void {
  previewEl.classList.add("empty");
  previewEl.textContent = message;
  copyBtn.disabled = true;
  downloadBtn.disabled = true;
  setStatus("");
  setNotice(null);
}

function wordCount(markdown: string): number {
  return markdown.split(/\s+/).filter(Boolean).length;
}

async function refresh(): Promise<void> {
  if (tabId === null) return;
  copyBtn.disabled = true;
  downloadBtn.disabled = true;
  setNotice(null);
  setStatus("Extracting…");
  try {
    const data = await runExtract(tabId, selectedMode(), hiddenToggle.checked);
    current = convert(data);
    renderPreview(data.html);
    if (data.usedFallback) {
      setNotice("Couldn't detect main content — showing full page.");
    }
    copyBtn.disabled = false;
    downloadBtn.disabled = false;
    setStatus(`≈ ${wordCount(current.markdown).toLocaleString()} words`);
  } catch {
    showBlocked("Can't read this page type.");
  }
}

async function copyToClipboard(): Promise<void> {
  if (!current) return;
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([current.richHtml], { type: "text/html" }),
        "text/plain": new Blob([current.markdown], { type: "text/plain" }),
      }),
    ]);
    setStatus("Copied — paste into Google Docs", "success");
  } catch {
    setStatus("Copy failed — click to retry", "error");
  }
}

function slugify(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return slug || "page";
}

async function downloadMarkdown(): Promise<void> {
  if (!current) return;
  const date = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(new Blob([current.markdown], { type: "text/markdown" }));
  try {
    await chrome.downloads.download({
      url,
      filename: `${slugify(current.title)}-${date}.md`,
      saveAs: false,
    });
    setStatus("Downloaded", "success");
  } catch {
    setStatus("Download failed", "error");
  } finally {
    // Give the download a moment to grab the blob before revoking.
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

async function init(): Promise<void> {
  copyBtn.addEventListener("click", () => void copyToClipboard());
  downloadBtn.addEventListener("click", () => void downloadMarkdown());
  for (const input of modeInputs) {
    input.addEventListener("change", () => void refresh());
  }
  hiddenToggle.addEventListener("change", () => void refresh());

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !isScriptable(tab.url)) {
    showBlocked("Can't read this page type.");
    return;
  }
  tabId = tab.id;
  await refresh();
}

void init();
