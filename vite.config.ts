import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: "app",
  plugins: [react()],
  build: { outDir: "../dist", emptyOutDir: true, sourcemap: true },
  test: {
    root: ".",
    include: ["shared/test/**/*.test.ts", "app/test/**/*.test.ts", "worker/test/**/*.test.ts"],
  },
});
