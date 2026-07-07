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

function isHidden(el: Element): boolean {
  if (el.getAttribute("aria-hidden") === "true") return true;
  const style = window.getComputedStyle(el);
  return style.display === "none" || style.visibility === "hidden";
}

// Recursively copy only the nodes that are actually rendered. Visibility must
// be checked on the live DOM (computed styles are empty on detached clones).
function cloneVisible(node: Node): Node | null {
  if (node.nodeType === Node.TEXT_NODE) return node.cloneNode();
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const el = node as Element;
  if (SKIP_TAGS.has(el.tagName.toUpperCase())) return null;
  if (isHidden(el)) return null;
  const copy = el.cloneNode(false) as Element;
  for (const child of Array.from(el.childNodes)) {
    const clonedChild = cloneVisible(child);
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

function extractFullPage(): string {
  const copy = cloneVisible(document.body) as Element | null;
  if (!copy) return "";
  absolutize(copy);
  return copy.innerHTML;
}

// Readability needs a minimum amount of text to be trusted; below that we
// treat the page as "no article found" and fall back to full-page capture.
const MIN_ARTICLE_CHARS = 200;

function extractArticle(): string | null {
  try {
    const clone = document.cloneNode(true) as Document;
    const article = new Readability(clone).parse();
    if (article?.content && (article.textContent ?? "").trim().length >= MIN_ARTICLE_CHARS) {
      return article.content;
    }
  } catch {
    // Unparseable page — caller falls back to full-page capture.
  }
  return null;
}

window.__pageMdExtract = (mode: ExtractMode): ExtractResult => {
  let html: string | null = null;
  let usedFallback = false;
  if (mode === "article") {
    html = extractArticle();
    if (html === null) usedFallback = true;
  }
  if (html === null) html = extractFullPage();
  return {
    html,
    title: document.title || location.hostname,
    url: location.href,
    usedFallback,
  };
};
