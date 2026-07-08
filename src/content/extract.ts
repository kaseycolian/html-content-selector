import { Readability } from "@mozilla/readability";
import type { ExtractMode, ExtractResult } from "../types";

// Elements that never contribute rendered text content.
const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "TEMPLATE",
  "IFRAME",
  "OBJECT",
  "EMBED",
  "CANVAS",
  "SVG",
  "VIDEO",
  "AUDIO",
  "SOURCE",
  "TRACK",
  "LINK",
  "META",
  "SLOT",
]);

// Inline style properties that can hide an element; stripped from kept
// clones in include-hidden mode so the content renders in the preview and
// isn't discarded by Readability's own visibility check.
const HIDING_STYLE_PROPS = ["display", "visibility", "opacity", "clip", "clip-path"];

function isHidden(el: Element): boolean {
  if (el.getAttribute("aria-hidden") === "true") return true;
  const style = window.getComputedStyle(el);
  return style.display === "none" || style.visibility === "hidden";
}

function stripHidingMarkers(el: Element): void {
  el.removeAttribute("hidden");
  el.removeAttribute("aria-hidden");
  if (el instanceof HTMLElement && el.getAttribute("style")) {
    for (const prop of HIDING_STYLE_PROPS) el.style.removeProperty(prop);
    if (!el.getAttribute("style")?.trim()) el.removeAttribute("style");
  }
}

// Recursively copy the rendered DOM. Visibility must be checked on the live
// DOM (computed styles are empty on detached clones). With includeHidden,
// hidden elements are kept and their hiding attributes/styles removed.
function cloneVisible(node: Node, includeHidden: boolean): Node | null {
  if (node.nodeType === Node.TEXT_NODE) return node.cloneNode();
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const el = node as Element;
  if (SKIP_TAGS.has(el.tagName.toUpperCase())) return null;
  if (!includeHidden && isHidden(el)) return null;
  const copy = el.cloneNode(false) as Element;
  if (includeHidden) stripHidingMarkers(copy);
  for (const child of Array.from(el.childNodes)) {
    const clonedChild = cloneVisible(child, includeHidden);
    if (clonedChild) copy.appendChild(clonedChild);
  }
  return copy;
}

function absolutize(root: Element): void {
  for (const a of root.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href");
    if (!href) continue;
    try {
      a.setAttribute("href", new URL(href, document.baseURI).href);
    } catch {
      a.removeAttribute("href");
    }
  }
  for (const img of root.querySelectorAll("img[src]")) {
    const src = img.getAttribute("src");
    if (!src) continue;
    try {
      img.setAttribute("src", new URL(src, document.baseURI).href);
    } catch {
      img.removeAttribute("src");
    }
    img.removeAttribute("srcset");
    img.removeAttribute("sizes");
  }
}

function extractFullPage(includeHidden: boolean): string {
  const copy = cloneVisible(document.body, includeHidden) as Element | null;
  if (!copy) return "";
  absolutize(copy);
  return copy.innerHTML;
}

// Readability needs a minimum amount of text to be trusted; below that we
// treat the page as "no article found" and fall back to full-page capture.
const MIN_ARTICLE_CHARS = 200;

function extractArticle(includeHidden: boolean): string | null {
  try {
    // Run Readability on a document rebuilt from the filtered clone so that
    // hidden-content semantics match full-page mode exactly. A <base> tag
    // keeps Readability's relative-URL fixing working.
    const body = cloneVisible(document.body, includeHidden) as Element | null;
    if (!body) return null;
    const doc = document.implementation.createHTMLDocument(document.title);
    const base = doc.createElement("base");
    base.href = document.baseURI;
    doc.head.appendChild(base);
    doc.body.replaceWith(doc.importNode(body, true));
    const article = new Readability(doc).parse();
    if (article?.content && (article.textContent ?? "").trim().length >= MIN_ARTICLE_CHARS) {
      return article.content;
    }
  } catch {
    // Unparseable page — caller falls back to full-page capture.
  }
  return null;
}

window.__pageMdExtract = (mode: ExtractMode, includeHidden: boolean): ExtractResult => {
  let html: string | null = null;
  let usedFallback = false;
  if (mode === "article") {
    html = extractArticle(includeHidden);
    if (html === null) usedFallback = true;
  }
  if (html === null) html = extractFullPage(includeHidden);
  return {
    html,
    title: document.title || location.hostname,
    url: location.href,
    usedFallback,
  };
};
