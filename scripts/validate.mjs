// Validates every lesson and question in content/.
// Fails (exit code 1) if any entry does not balance, uses an unknown account,
// lacks an explanation, or is otherwise malformed. Runs before every build.
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadContent } from './load-content.mjs';
import { validateContent } from '../src/js/engine.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let content;
try { content = loadContent(root); } catch (e) { console.error('✗ ' + e.message); process.exit(1); }
const { errors, stats } = validateContent(content);
if (errors.length) {
  console.error(`✗ Content validation failed with ${errors.length} problem(s):\n`);
  for (const e of errors) console.error('  • ' + e);
  process.exit(1);
}
console.log(`✓ Content valid: ${stats.topics} topics, ${stats.concepts} concepts, ${stats.questions} questions, ${stats.interview} interview Q&As`);
console.log('  by level:', JSON.stringify(stats.byLevel), ' by type:', JSON.stringify(stats.byType));
