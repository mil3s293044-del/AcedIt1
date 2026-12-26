/* Acedit v2 on its own. The live app's config, build and deploy do not know this folder exists. */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
const here = p => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  root: here('.'), plugins: [react()], envDir: here('.'),
  // some shared helpers use the live app's "@" shortcut
  resolve: { alias: { '@': here('../src') } },
  server: { port: 5180, fs: { allow: [here('..')] } },
  // the live app's Tailwind and PostCSS setup stays out
  css: { postcss: { plugins: [] } },
  build: { outDir: here('./dist'), emptyOutDir: true, assetsInlineLimit: 1e8 },
});
