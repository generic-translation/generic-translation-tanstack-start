import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.ts", server: "src/server.ts" },
  format: ["esm", "cjs"],
  dts: true,
  sourcemap: true,
  clean: true,
  splitting: false,
  target: "es2022",
  external: [
    "react",
    "react-dom",
    /^@tanstack\//,
    "@generic-translation/core",
    /^@generic-translation\/react(\/.*)?$/,
    /^node:/,
  ],
});
