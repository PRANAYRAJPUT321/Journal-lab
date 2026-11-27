// Build: validate content → copy src/ to dist/ → bundle content into dist/content.json
// → stamp a version into the service worker so installed apps update.
import { cpSync, rmSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { loadContent } from './load-content.mjs';
import { validateContent } from '../src/js/engine.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const content = loadContent(root);
const { errors, stats } = validateContent(content);
if (errors.length) {
  console.error(`✗ Build stopped: ${errors.length} content problem(s). Run "npm run validate" for details.`);
  for (const e of errors.slice(0, 50)) console.error('  • ' + e);
  process.exit(1);
}
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(join(root, 'src'), dist, { recursive: true });
for (const t of content.topics) delete t.file;
writeFileSync(join(dist, 'content.json'), JSON.stringify(content));

const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else files.push(relative(dist, p).split('\\').join('/')); } };
walk(dist);
const h = createHash('sha256');
for (const f of files.sort()) h.update(f).update(readFileSync(join(dist, f)));
const version = h.digest('hex').slice(0, 10);
const precache = ['./', ...files.filter((f) => f !== 'sw.js' && !f.endsWith('.txt') && f !== 'og.png')];
const swPath = join(dist, 'sw.js');
writeFileSync(swPath, readFileSync(swPath, 'utf8').replace('__VERSION__', version).replace('"__FILES__"', JSON.stringify(precache)));
const idx = join(dist, 'index.html');
writeFileSync(idx, readFileSync(idx, 'utf8').replaceAll('__VERSION__', version).replaceAll('__QCOUNT__', String(stats.questions)));
console.log(`✓ Built dist/ (version ${version}): ${stats.questions} questions, ${files.length} files`);
