/* Acedit v2 on its own. The live app's config, build and deploy do not know this folder exists. */
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
const here = p => fileURLToPath(new URL(p, import.meta.url));
/* What the built page may load and talk to, and nothing else. If something harmful ever got into the page, this stops it
   running code from elsewhere or sending a student's sign-in away. Render can't read headers from the repo, so it's in the page */
const csp = env => `default-src 'none'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' ${env.VITE_V2_SUPABASE_URL || ''}; frame-src https://challenges.cloudflare.com; form-action 'self'; base-uri 'none'`;
const guard = env => ({ name: 'guard', apply: 'build', transformIndexHtml: { order: 'post', handler: h => h.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp(env)}">\n<meta name="referrer" content="no-referrer">`) } });
export default defineConfig(({ mode }) => ({
  root: here('.'), plugins: [react(), guard(loadEnv(mode, here('.'), 'VITE_V2_'))], envDir: here('.'),
  // some shared helpers use the live app's "@" shortcut
  resolve: { alias: { '@': here('../src') } },
  server: { port: 5180, fs: { allow: [here('..')] } },
  // the live app's Tailwind and PostCSS setup stays out
  css: { postcss: { plugins: [] } },
  build: { outDir: here('./dist'), emptyOutDir: true, assetsInlineLimit: 1e8 },
}));
