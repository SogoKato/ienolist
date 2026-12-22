import { readFileSync } from "node:fs";
import { defineConfig, mergeConfig, type Plugin } from "vite";
import app from "./vite.config.ts";

// The demo (pnpm build:demo, then wrangler deploy -c wrangler.demo.jsonc): the web app with its API
// answered in the page (src/demo/server.ts), as static files with nothing behind them. Its own
// entry (src/demo/main.tsx) registers no service worker; it is not installable and not for search
// engines, so nobody takes it for a household's real lists.
const fromPublic = (name: string) => readFileSync(new URL(`public/${name}`, import.meta.url));

const demo: Plugin = {
  name: "ienolist-demo",
  transformIndexHtml: {
    order: "pre",
    handler: (html) =>
      html
        .replace("/src/main.tsx", "/src/demo/main.tsx")
        .replace(/\n\s*<link rel="manifest"[^>]*>/, "")
        .replace("<title>家のリスト</title>", '<meta name="robots" content="noindex" />\n    <title>家のリスト（デモ）</title>'),
  },
  // Of the app's public files, only the icons; and the same headers, also asking search engines to
  // leave it out. In the same rule for every path: a second one would take the place of the first.
  generateBundle() {
    for (const fileName of ["icon.svg", "icon-192.png"]) this.emitFile({ type: "asset", fileName, source: fromPublic(fileName) });
    const headers = String(fromPublic("_headers")).replace("\n/*\n", "\n/*\n  X-Robots-Tag: noindex\n");
    if (!headers.includes("X-Robots-Tag")) throw new Error("public/_headers has no rule for /* to add X-Robots-Tag to");
    this.emitFile({ type: "asset", fileName: "_headers", source: headers });
  },
};

export default mergeConfig(
  app,
  defineConfig({
    mode: "demo",
    publicDir: false,
    plugins: [demo],
    build: { outDir: "../dist/demo" },
  }),
);
