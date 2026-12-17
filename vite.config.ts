import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";

/** A new ID for every build, so an open copy of the app can tell it is out of date (review 006, M1). */
const BUILD_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Writes version.json beside the app; the app compares it with the build it is running. */
const versionFile = (): Plugin => ({
  name: "entelechy-version",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ build: BUILD_ID }) });
  },
});

export default defineConfig({
  root: "app",
  plugins: [react(), versionFile()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  build: { outDir: "../dist", emptyOutDir: true, sourcemap: true },
  test: {
    root: ".",
    include: ["shared/test/**/*.test.ts", "app/test/**/*.test.ts", "worker/test/**/*.test.ts"],
  },
});
