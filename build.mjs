import * as esbuild from "esbuild";
import { cpSync, rmSync } from "node:fs";

const watch = process.argv.includes("--watch");

const options = {
  entryPoints: {
    "popup/popup": "src/popup/popup.ts",
    "content/extract": "src/content/extract.ts",
  },
  bundle: true,
  // chrome.scripting.executeScript injects classic scripts, not ES modules
  format: "iife",
  target: "chrome120",
  outdir: "dist",
  sourcemap: false,
  logLevel: "info",
};

const copyStatic = () => {
  cpSync("src/manifest.json", "dist/manifest.json");
  cpSync("src/popup/popup.html", "dist/popup/popup.html");
  cpSync("src/popup/popup.css", "dist/popup/popup.css");
  cpSync("src/popup/theme", "dist/popup/theme", { recursive: true });
  cpSync("icons", "dist/icons", { recursive: true });
};

rmSync("dist", { recursive: true, force: true });

if (watch) {
  const ctx = await esbuild.context({
    ...options,
    plugins: [{ name: "copy-static", setup: (b) => b.onEnd(copyStatic) }],
  });
  await ctx.watch();
} else {
  await esbuild.build(options);
  copyStatic();
}
