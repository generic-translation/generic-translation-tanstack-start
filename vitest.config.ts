import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const src = (p: string) => fileURLToPath(new URL(`./src/${p}`, import.meta.url));
const dep = (p: string) => fileURLToPath(new URL(`./node_modules/${p}`, import.meta.url));

export default defineConfig({
  esbuild: { jsx: "automatic" },
  resolve: {
    // The linked @generic-translation/react has its own node_modules; force one shared React instance.
    dedupe: ["react", "react-dom"],
    alias: [
      { find: /^react$/, replacement: dep("react/index.js") },
      { find: /^react\/jsx-runtime$/, replacement: dep("react/jsx-runtime.js") },
      { find: /^react\/jsx-dev-runtime$/, replacement: dep("react/jsx-dev-runtime.js") },
      { find: /^react-dom$/, replacement: dep("react-dom/index.js") },
      { find: /^react-dom\/server$/, replacement: dep("react-dom/server.node.js") },
      { find: /^react-dom\/client$/, replacement: dep("react-dom/client.js") },
      { find: /^@generic-translation\/tanstack-start\/server$/, replacement: src("server.ts") },
      { find: /^@generic-translation\/tanstack-start$/, replacement: src("index.ts") },
    ],
  },
  test: {
    environment: "node",
    include: ["test/**/*.test.{ts,tsx}"],
    restoreMocks: true,
    server: { deps: { inline: [/@generic-translation\//, /@tanstack\//] } },
  },
});
