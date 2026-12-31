import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { execSync } from "child_process";
import { readdirSync, readFileSync } from "fs";
import { fileURLToPath } from "url";

function gitVersion(): string {
  try {
    return execSync("git describe --tags --always", { encoding: "utf-8" }).trim();
  } catch {
    return "dev";
  }
}

// pdf.js fetches its character maps and image decoders only when a PDF needs
// them, so Vite does not see them. Serve and ship them under /pdfjs/, where
// PdfViewer.tsx tells pdf.js to look.
function pdfjsAssets(): Plugin {
  const root = fileURLToPath(new URL("./node_modules/pdfjs-dist/", import.meta.url));
  const files = ["cmaps", "wasm"]
    .flatMap((dir) => readdirSync(root + dir).map((name) => `${dir}/${name}`))
    .filter((file) => /^cmaps|jbig2|openjpeg/i.test(file));

  return {
    name: "pdfjs-assets",
    configureServer(server) {
      server.middlewares.use("/pdfjs", (req, res, next) => {
        const file = (req.url ?? "").split("?")[0].slice(1);
        if (!files.includes(file)) return next();
        res.setHeader("Content-Type", file.endsWith(".js") ? "text/javascript" : "application/octet-stream");
        res.end(readFileSync(root + file));
      });
    },
    generateBundle() {
      for (const file of files) {
        this.emitFile({ type: "asset", fileName: `pdfjs/${file}`, source: readFileSync(root + file) });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), pdfjsAssets()],
  build: {
    // Keep the existing production target for older system webviews.
    target: ["es2020", "edge88", "firefox78", "chrome87", "safari14"],
  },
  resolve: {
    alias: [{ find: /^pdfjs-dist$/, replacement: "pdfjs-dist/legacy/build/pdf.mjs" }],
  },
  define: {
    __APP_VERSION__: JSON.stringify(gitVersion()),
  },
  server: {
    port: 1420,
    strictPort: true
  },
  clearScreen: false
});
