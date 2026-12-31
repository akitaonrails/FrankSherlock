// @vitest-environment node
import { describe, it, expect } from "vitest";
import { loadConfigFromFile, type Plugin } from "vite";

describe("pdfjs-assets plugin", () => {
  it("ships the files pdf.js fetches for Asian text and scanned pages", async () => {
    const loaded = await loadConfigFromFile({ command: "build", mode: "production" });
    const plugins = loaded?.config.plugins?.flat() as Plugin[];
    const plugin = plugins.find((p) => p.name === "pdfjs-assets");
    const generateBundle = plugin?.generateBundle as unknown as (this: object) => void;

    const shipped = new Map<string, number>();
    generateBundle.call({
      emitFile: (file: { fileName: string; source: Uint8Array }) => shipped.set(file.fileName, file.source.length),
    });

    for (const name of [
      "cmaps/UniGB-UCS2-H.bcmap",
      "cmaps/90ms-RKSJ-H.bcmap",
      "cmaps/KSCms-UHC-H.bcmap",
      "wasm/jbig2.wasm",
      "wasm/jbig2_nowasm_fallback.js",
      "wasm/openjpeg.wasm",
      "wasm/openjpeg_nowasm_fallback.js",
    ]) {
      expect(shipped.get(`pdfjs/${name}`), name).toBeGreaterThan(0);
    }
  });
});
