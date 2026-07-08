export type ExtractMode = "article" | "full";

export interface ExtractResult {
  html: string;
  title: string;
  url: string;
  usedFallback: boolean;
}

declare global {
  interface Window {
    __pageMdExtract?: (mode: ExtractMode, includeHidden: boolean) => ExtractResult;
  }
}
