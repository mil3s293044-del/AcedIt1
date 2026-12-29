/* Puts the marking server in one file, so it can be pasted into Supabase. `npm run build:mark` */
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { bank } from './bank.js';
const here = p => fileURLToPath(new URL(p, import.meta.url));
export const OUT = here('../supabase/functions/mark/index.ts');
export const make = () => build({ entryPoints: [here('./function.js')], bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', charset: 'utf8', external: ['npm:*'], write: false,
  // the questions go in as plain data, without the lesson pictures and word matching that live beside them
  plugins: [{ name: 'bank', setup: b => b.onLoad({ filter: /server.bank\.js$/ }, () => ({ contents: 'const Q = ' + JSON.stringify(bank()) + ';\nexport const bank = () => Q;' })) }],
  legalComments: 'none', banner: { js: '// @ts-nocheck\n// Made by `npm run build:mark` from v2/server. Change it there, not here.' } }).then(r => r.outputFiles[0].text);
if (process.argv[1] == here('./build.mjs')) { const { writeFileSync } = await import('node:fs'); writeFileSync(OUT, await make()); console.log('built', OUT) }
