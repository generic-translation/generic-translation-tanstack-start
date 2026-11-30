import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";

export default defineConfig({
  server: { port: 3000 },
  // One React for the app and for the linked @generic-translation packages.
  resolve: { dedupe: ["react", "react-dom"] },
  plugins: [tanstackStart(), viteReact()],
});
