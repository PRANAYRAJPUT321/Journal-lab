// Progress saved in the browser (localStorage). Export/import as JSON.
const KEY = 'journal-lab:v1';
const BOXES = [1, 2, 4, 7, 15]; // spaced-repetition intervals (days)

export function today(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return today(new Date(y, m - 1, d + n));
}

function blank() {
  return {
    v: 1,
    uid: Math.random().toString(36).slice(2) + Date.now().toString(36),
    created: today(),
    attempts: {}, // qid -> { n, c, last (1/0), ts, t (topic id) }
    srs: {}, // qid -> { box, due }
    days: {}, // yyyy-mm-dd -> { n, min }
    seen: {}, // concept id -> true
    interview: {}, // interview id -> 'got' | 'review'
    mocks: [], // { ts, score, correct, total }
    settings: { theme: 'auto', hinglish: false, unlockAll: false },
    custom: [], // imported topics
  };
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v === 1) return { ...blank(), ...s, settings: { ...blank().settings, ...(s.settings || {}) } };
  } catch { /* ignore */ }
  return blank();
}

export const S = load();
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { console.warn('Could not save progress', e); }
}

export function record(qid, correct, topicId) {
  const a = S.attempts[qid] || { n: 0, c: 0 };
  a.n++; if (correct) a.c++;
  a.last = correct ? 1 : 0; a.ts = Date.now(); a.t = topicId;
  S.attempts[qid] = a;
  const t = today();
  if (!correct) S.srs[qid] = { box: 0, due: addDays(t, 1) };
  else if (S.srs[qid]) {
    const box = S.srs[qid].box + 1;
    if (box >= BOXES.length) delete S.srs[qid];
    else S.srs[qid] = { box, due: addDays(t, BOXES[box]) };
  }
  save();
}

export function markDay(n, min) {
  const t = today();
  const prev = S.days[t];
  S.days[t] = { n: (prev?.n || 0) + n, min: prev ? prev.min && min : min };
  save();
}

export function streakInfo() {
  const t = today();
  const doneToday = !!S.days[t];
  let d = doneToday ? t : addDays(t, -1);
  let streak = 0;
  while (S.days[d]) { streak++; d = addDays(d, -1); }
  const yesterday = addDays(t, -1);
  const anyBefore = Object.keys(S.days).some((k) => k < yesterday);
  const missedYesterday = !doneToday && !S.days[yesterday] && anyBefore;
  let best = 0, run = 0, prev = null;
  for (const k of Object.keys(S.days).sort()) {
    run = prev && addDays(prev, 1) === k ? run + 1 : 1;
    best = Math.max(best, run); prev = k;
  }
  return { streak, doneToday, missedYesterday, best, total: Object.keys(S.days).length };
}

export function dueReviews() {
  const t = today();
  return Object.entries(S.srs).filter(([, v]) => v.due <= t).sort((a, b) => a[1].due.localeCompare(b[1].due) || a[1].box - b[1].box).map(([k]) => k);
}

export function exportProgress() {
  return JSON.stringify({ app: 'journal-lab', exported: new Date().toISOString(), progress: S }, null, 1);
}
export function importProgress(text) {
  const data = JSON.parse(text);
  const p = data.progress || data;
  if (!p || p.v !== 1 || typeof p.attempts !== 'object') throw new Error('This file is not a Journal Lab progress export.');
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, blank(), p, { settings: { ...blank().settings, ...(p.settings || {}) } });
  save();
}
export function resetProgress() {
  const keep = { settings: S.settings, custom: S.custom, uid: S.uid };
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, blank(), keep);
  save();
}
