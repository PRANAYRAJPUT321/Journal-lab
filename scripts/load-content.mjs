import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Reads every JSON file under content/ and returns one content object.
export function loadContent(root) {
  const dir = join(root, 'content');
  const read = (f) => {
    try { return JSON.parse(readFileSync(f, 'utf8')); }
    catch (e) { throw new Error(`Invalid JSON in ${f}: ${e.message}`); }
  };
  const { accounts } = read(join(dir, 'accounts.json'));
  const { glossary } = read(join(dir, 'glossary.json'));
  const levels = read(join(dir, 'levels.json'));
  const topics = readdirSync(join(dir, 'topics'))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => ({ ...read(join(dir, 'topics', f)), file: f }));
  return { accounts, glossary, levels: levels.levels, unlock: levels.unlock, topics };
}
