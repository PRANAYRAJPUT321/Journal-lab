// Journal Lab — app shell, router and screens.
import { indexContent, instantiate, hash, shuffle, rng, fmt, validateQuestion, parseLine } from './engine.js';
import { S, save, record, markDay, streakInfo, dueReviews, exportProgress, importProgress, resetProgress, today } from './state.js';
import { h, $, toast, sheet, entryTable, reportLink, download, pickFile, pct, bar, REPO } from './ui.js';
import { renderQuestion } from './questions.js';
import { registerSW, showInstall, canPrompt, promptInstall, isIOS, onInstallChange } from './pwa.js';

let RAW = null; // content.json as loaded
let C = null; // indexed content
let cleanup = null; // called on route change (timers)
const view = () => $('#view');

// ---------------- content & stats ----------------
function buildContent() {
  const custom = (S.custom || []).map((t) => ({ ...t, custom: true }));
  const accounts = [...RAW.accounts, ...custom.flatMap((t) => t.accounts || [])];
  C = indexContent({ ...RAW, accounts, topics: [...RAW.topics, ...custom] });
  C.byLevel = {};
  for (const t of C.topics) if (!t.custom) (C.byLevel[t.level] ||= []).push(t);
}
const builtInTopics = () => C.topics.filter((t) => !t.custom);
const customTopics = () => C.topics.filter((t) => t.custom);
const levelMeta = (n) => C.levels.find((l) => l.n === n);
const qsOf = (topics) => topics.flatMap((t) => (t.questions || []).map((q) => ({ q, topic: t })));

function statsFor(items) {
  let att = 0, right = 0;
  for (const { q } of items) { const a = S.attempts[q.id]; if (a) { att++; if (a.last) right++; } }
  return { total: items.length, att, right, acc: att ? right / att : 0 };
}
function levelStats(n) {
  const s = statsFor(qsOf(C.byLevel[n] || []));
  const need = Math.min(C.unlock.minAttempts, s.total);
  s.need = need;
  s.ready = s.total > 0 && s.att >= need && s.acc >= C.unlock.accuracy;
  return s;
}
function unlocked(n) {
  if (n <= 1 || S.settings.unlockAll) return true;
  for (let k = 1; k < n; k++) if (!levelStats(k).ready) return false;
  return true;
}
const topicStats = (t) => statsFor(qsOf([t]));
function weakTopics(limit = 5) {
  return C.topics.map((t) => ({ t, s: topicStats(t), due: (t.questions || []).filter((q) => S.srs[q.id]).length }))
    .filter((x) => x.s.att > 0 && (x.s.acc < 0.8 || x.due > 0))
    .sort((a, b) => a.s.acc - b.s.acc || b.due - a.due).slice(0, limit);
}
const seedFor = (qid) => hash(`${S.uid}:${qid}:${S.attempts[qid]?.n || 0}`);

// ---------------- shell ----------------
function shell() {
  const app = $('#app');
  app.replaceChildren(
    h('header', { class: 'top' },
      h('a', { href: '#/', class: 'brand', 'aria-label': 'Journal Lab home' }, h('img', { src: 'icon-192.png', alt: '', width: 30, height: 30 }), h('span', null, 'Journal Lab')),
      h('div', { class: 'top-right' }, h('span', { id: 'streak-pill', class: 'pill' }), h('button', { id: 'install-btn', class: 'btn small primary', hidden: true, onclick: installFlow }, '⤓ Install app'))),
    h('main', { id: 'view', tabindex: '-1' }),
    h('footer', { class: 'foot' },
      h('p', null, 'Built by Pranay · Free forever · No login · Progress stays on this device'),
      h('p', null, h('a', { href: `${REPO}/issues/new?title=${encodeURIComponent('Mistake report')}`, target: '_blank', rel: 'noopener' }, '⚑ Report a mistake'), ' · ', h('a', { href: '#/settings' }, 'Settings'), ' · ', h('a', { href: '#/ref' }, 'Reference'))),
    h('nav', { class: 'tabs', 'aria-label': 'Main' },
      tab('#/', '⌂', 'Home'), tab('#/learn', '▤', 'Learn'), tab('#/daily', '★', "Today's 10"), tab('#/progress', '📈', 'Progress'), tab('#/more', '☰', 'More')));
  updateChrome();
  onInstallChange(updateChrome);
}
function tab(href, icon, label) { return h('a', { href, class: 'tab', 'data-href': href }, h('span', { class: 'tab-ico', 'aria-hidden': 'true' }, icon), h('span', null, label)); }
function updateChrome() {
  const si = streakInfo();
  const pill = $('#streak-pill');
  if (pill) { pill.textContent = `🔥 ${si.streak}`; pill.title = `${si.streak}-day streak`; }
  const ib = $('#install-btn');
  if (ib) ib.hidden = !showInstall();
  const r = '#/' + (location.hash.slice(2).split('/')[0] || '');
  document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.href === (r === '#/' ? '#/' : r) || (r === '#/minimum' && t.dataset.href === '#/daily')));
}
async function installFlow() {
  if (canPrompt()) { const ok = await promptInstall(); if (ok) toast('Installed! Open Journal Lab from your home screen.'); return; }
  sheet('Install Journal Lab', isIOS()
    ? h('ol', { class: 'steps' }, h('li', null, 'Open this page in Safari.'), h('li', null, 'Tap the Share button (square with an arrow).'), h('li', null, 'Choose "Add to Home Screen", then "Add".'), h('li', null, 'Open Journal Lab from your home screen — it works offline.'))
    : h('ol', { class: 'steps' }, h('li', null, 'Open this page in Chrome or Edge.'), h('li', null, 'Tap the ⋮ menu → "Install app" or "Add to Home screen".'), h('li', null, 'On a computer, click the install icon in the address bar.')));
}

// ---------------- router ----------------
const routes = {
  '': home, learn, topic: topicPage, practice: practiceTopic, daily: () => daily(false), minimum: () => daily(true),
  review, progress, mock, interview, ref: reference, settings, more,
};
function route() {
  if (cleanup) { cleanup(); cleanup = null; }
  const [name, ...args] = location.hash.replace(/^#\/?/, '').split('/');
  const fn = routes[name] || home;
  view().replaceChildren();
  fn(...args.map(decodeURIComponent));
  updateChrome();
  window.scrollTo(0, 0);
}
const go = (path) => { if (location.hash === path) route(); else location.hash = path; };
function page(title, ...kids) { view().append(h('section', { class: 'page' }, title ? h('h1', null, title) : null, kids)); }

// ---------------- home ----------------
function home() {
  const si = streakInfo();
  const due = dueReviews().filter((id) => C.questions[id]).length;
  const cur = [1, 2, 3, 4, 5, 6].find((n) => unlocked(n) && !levelStats(n).ready && (C.byLevel[n] || []).length) || 1;
  const ls = levelStats(cur);
  let msg;
  if (si.doneToday) msg = h('p', { class: 'note ok' }, `✓ Done for today. ${si.streak}-day streak — see you tomorrow!`);
  else if (si.missedYesterday) msg = h('p', { class: 'note warn' }, '⚠ You missed yesterday. Never miss twice — a Minimum Day (3 entries, ~3 minutes) keeps your habit alive.');
  else if (si.streak) msg = h('p', { class: 'note' }, `🔥 ${si.streak}-day streak. Keep it going today.`);
  else msg = h('p', { class: 'note' }, 'Start a streak: 10 questions a day, about 10 minutes.');
  page(null,
    h('div', { class: 'hero' },
      h('h1', null, 'Learn journal entries by doing them.'),
      h('p', { class: 'lead' }, 'From the accounting equation to Ind AS and fund NAV — for MBA/PGDM finance students preparing for exams and placements.'),
      msg,
      h('a', { href: '#/daily', class: 'btn primary huge' }, "★ Start Today's 10", h('small', null, `${10 - Math.min(4, due)} new + ${Math.min(4, due)} review · ~10 min`)),
      h('a', { href: '#/minimum', class: 'btn ghost block' }, 'Minimum day — just 3 entries')),
    h('div', { class: 'grid2' },
      statCard('Streak', `${si.streak} 🔥`, `Best ${si.best} · ${si.total} days total`),
      statCard('Due for review', String(due), due ? h('a', { href: '#/review' }, 'Review now →') : 'Nothing due'),
      statCard(`Level ${cur}`, pct(ls.acc), `${ls.att}/${ls.total} tried · unlock at 80%`),
      statCard('Questions', String(Object.keys(C.questions).length), `${builtInTopics().length} topics · 6 levels`)),
    h('h2', null, 'Continue learning'),
    levelCard(cur, true),
    h('div', { class: 'tiles' },
      tile('#/learn', '▤', 'All levels', 'L1 Foundations → L6 Professional tracks'),
      tile('#/mock', '⏱', 'Mock test', '30 questions · 30 minutes · out of 100'),
      tile('#/interview', '🎤', 'Interview mode', 'Point → Explanation → Example → Conclusion'),
      tile('#/review', '↻', 'Weak topics', 'Your wrong answers come back here'),
      tile('#/ref', '📖', 'Reference', 'Golden rules, chart of accounts, glossary, cheat sheets'),
      tile('#/progress', '◔', 'Progress', 'Status → Target → Gap → Next action')),
    showInstall() ? h('div', { class: 'install-card' }, h('div', null, h('b', null, 'Install Journal Lab'), h('p', { class: 'muted small' }, 'Add it to your home screen — opens full-screen and works offline.')), h('button', { class: 'btn primary', onclick: installFlow }, 'Install')) : null);
}
function statCard(label, value, sub) { return h('div', { class: 'stat' }, h('div', { class: 'stat-label' }, label), h('div', { class: 'stat-value' }, value), h('div', { class: 'stat-sub' }, sub)); }
function tile(href, icon, title, sub) { return h('a', { href, class: 'tile' }, h('span', { class: 'tile-ico', 'aria-hidden': 'true' }, icon), h('span', null, h('b', null, title), h('small', null, sub))); }

function more() {
  page('More',
    h('div', { class: 'tiles' },
      tile('#/mock', '⏱', 'Mock test', 'Timed placement-style test'),
      tile('#/interview', '🎤', 'Interview mode', 'Model answers and cross-questions'),
      tile('#/review', '↻', 'Weak topics & review', 'Spaced repetition of wrong answers'),
      tile('#/ref', '📖', 'Reference', 'Charts, glossary, cheat sheets, printable summaries'),
      tile('#/settings', '⚙', 'Settings', 'Theme, Hinglish hints, backup, import questions'),
      showInstall() ? h('button', { class: 'tile', onclick: installFlow }, h('span', { class: 'tile-ico' }, '⤓'), h('span', null, h('b', null, 'Install app'), h('small', null, 'Home screen, offline'))) : null));
}

// ---------------- learn ----------------
function levelCard(n, compact = false) {
  const meta = levelMeta(n);
  const s = levelStats(n);
  const open = unlocked(n);
  const topics = C.byLevel[n] || [];
  return h('div', { class: 'level' + (open ? '' : ' locked') },
    h('div', { class: 'level-head' },
      h('span', { class: 'lvl-badge' }, 'L' + n),
      h('div', null, h('h3', null, meta.title), h('p', { class: 'muted small' }, meta.blurb)),
      h('span', { class: 'lvl-status' }, !open ? '🔒' : s.ready ? '✓' : pct(s.acc))),
    open ? bar(s.att ? s.acc : 0, s.ready ? 'good' : '') : null,
    h('p', { class: 'small muted' }, open
      ? (s.ready ? `Complete — ${pct(s.acc)} accuracy on ${s.att} questions.` : `${s.att}/${s.total} questions tried · accuracy ${pct(s.acc)} · need ${pct(C.unlock.accuracy)} on at least ${s.need} to unlock the next level.`)
      : `Locked — reach ${pct(C.unlock.accuracy)} accuracy in Level ${n - 1} to unlock.`),
    !compact || open ? h('ul', { class: 'topic-list' }, topics.map((t) => {
      const ts = topicStats(t);
      return h('li', null, h('a', { href: open ? `#/topic/${t.id}` : '#/learn', class: 'topic-link' + (open ? '' : ' disabled'), onclick: open ? null : (e) => { e.preventDefault(); toast(`Reach 80% in Level ${n - 1} first (or unlock all in Settings).`); } },
        h('span', null, t.title), h('span', { class: 'muted small' }, ts.att ? `${pct(ts.acc)} · ${ts.att}/${ts.total}` : `${ts.total} Qs`)));
    })) : null);
}
function learn() {
  const custom = customTopics();
  page('Levels', h('p', { class: 'muted' }, 'Each level unlocks at 80% accuracy on the level before it. Read the lesson, then practise.'),
    [1, 2, 3, 4, 5, 6].filter((n) => (C.byLevel[n] || []).length).map((n) => levelCard(n)),
    custom.length ? h('div', { class: 'level' }, h('div', { class: 'level-head' }, h('span', { class: 'lvl-badge' }, '★'), h('div', null, h('h3', null, 'My question bank'), h('p', { class: 'muted small' }, 'Questions you imported in Settings. Always unlocked.'))),
      h('ul', { class: 'topic-list' }, custom.map((t) => { const ts = topicStats(t); return h('li', null, h('a', { href: `#/practice/${t.id}`, class: 'topic-link' }, h('span', null, t.title), h('span', { class: 'muted small' }, ts.att ? `${pct(ts.acc)} · ${ts.att}/${ts.total}` : `${ts.total} Qs`))); }))) : null);
}

function conceptCard(c, t, i) {
  const S1 = (n, title, ...kids) => h('div', { class: 'step' }, h('div', { class: 'step-n' }, n), h('div', { class: 'step-body' }, h('h4', null, title), kids));
  return h('article', { class: 'concept' },
    h('h2', null, `${i + 1}. ${c.title}`),
    S1(1, 'In simple words', h('p', null, c.simple), S.settings.hinglish && c.hinglish ? h('p', { class: 'hinglish' }, '💬 ' + c.hinglish) : null),
    S1(2, 'Technical definition', h('p', null, c.technical)),
    S1(3, 'Real-life example', h('p', null, c.example)),
    c.entry ? S1(4, 'Journal entry', entryTable(c.entry.lines.map((l) => { const p = parseLine(l); return { ...p, amt: Number(p.amt) }; }), C.coa, c.entry.narration)) : null,
    S1(c.entry ? 5 : 4, 'Why it matters', h('p', null, c.why), c.usgaap ? h('p', { class: 'usgaap' }, h('b', null, 'US GAAP: '), c.usgaap) : null),
    (c.interview || []).length ? S1(c.entry ? 6 : 5, 'Interview questions', (c.interview || []).map((iv) => interviewAnswer(iv))) : null);
}
function interviewAnswer(iv, open = false) {
  return h('details', { class: 'iv', open },
    h('summary', null, iv.q),
    h('div', { class: 'peec' },
      h('p', null, h('b', null, 'POINT → '), iv.point),
      h('p', null, h('b', null, 'EXPLANATION → '), iv.explanation),
      h('p', null, h('b', null, 'EXAMPLE → '), iv.example),
      h('p', null, h('b', null, 'CONCLUSION → '), iv.conclusion)),
    (iv.cross || []).length ? h('div', { class: 'cross' }, h('div', { class: 'label' }, 'Likely cross-questions'), iv.cross.map((x) => h('details', null, h('summary', null, x.q), h('p', null, x.a)))) : null);
}

function topicPage(id) {
  const t = C.topics.find((x) => x.id === id);
  if (!t) return page('Not found', h('p', null, 'That topic does not exist.'), h('a', { href: '#/learn', class: 'btn' }, 'Back to levels'));
  if (!t.custom && !unlocked(t.level)) return page('Locked', h('p', null, `Reach 80% accuracy in Level ${t.level - 1} to unlock this topic, or turn on "Unlock all levels" in Settings.`), h('a', { href: '#/learn', class: 'btn' }, 'Back to levels'));
  (t.concepts || []).forEach((c) => (S.seen[c.id] = true)); save();
  const ts = topicStats(t);
  const hingBtn = h('button', { class: 'btn ghost small', onclick: () => { S.settings.hinglish = !S.settings.hinglish; save(); route(); } }, S.settings.hinglish ? '💬 Hinglish hints: on' : '💬 Hinglish hints: off');
  page(null,
    h('p', { class: 'crumbs' }, h('a', { href: '#/learn' }, 'Levels'), ` › L${t.level} ${levelMeta(t.level)?.title || ''}`),
    h('h1', null, t.title), h('p', { class: 'lead' }, t.summary || ''),
    h('div', { class: 'row' }, hingBtn, h('a', { href: `#/practice/${t.id}`, class: 'btn primary small' }, `Practise (${(t.questions || []).length}) →`)),
    (t.concepts || []).map((c, i) => conceptCard(c, t, i)),
    t.cheats?.length ? h('div', { class: 'cheats' }, h('h2', null, 'Entry cheat sheet'), h('ul', null, t.cheats.map((x) => h('li', null, x)))) : null,
    h('div', { class: 'practice-cta' }, h('h2', null, `${(t.concepts || []).length ? (t.concepts.some((c) => c.entry) ? 7 : 6) : 1}. Practise`),
      h('p', null, ts.att ? `You have tried ${ts.att} of ${ts.total} questions here, accuracy ${pct(ts.acc)}.` : `${ts.total} questions with instant correction. Wrong answers go to your weak-topics list.`),
      h('a', { href: `#/practice/${t.id}`, class: 'btn primary block' }, 'Start practice →')),
    reportLink(`topic ${t.id} (${t.title})`, ''));
}

// ---------------- sessions ----------------
function orderForPractice(t) {
  const qs = (t.questions || []).slice();
  const r = rng(hash(S.uid + t.id + today()));
  const rank = (q) => { const a = S.attempts[q.id]; if (!a) return 0; if (!a.last) return 1; return 2; };
  return shuffle(qs, r).sort((a, b) => rank(a) - rank(b) || (S.attempts[a.id]?.ts || 0) - (S.attempts[b.id]?.ts || 0));
}
function practiceTopic(id) {
  const t = C.topics.find((x) => x.id === id);
  if (!t) return go('#/learn');
  if (!t.custom && !unlocked(t.level)) return go(`#/topic/${id}`);
  const items = orderForPractice(t).slice(0, 10).map((q) => ({ q, topic: t }));
  runSession(`${t.title}`, items, { back: t.custom ? '#/learn' : `#/topic/${t.id}`, again: () => practiceTopic(id) });
}

function frontierNew(n, exclude, typeFilter) {
  const topics = C.topics.filter((t) => t.custom || unlocked(t.level));
  const buckets = topics.map((t) => (t.questions || []).filter((q) => !S.attempts[q.id] && !exclude.has(q.id) && typeFilter(q)).map((q) => ({ q, topic: t }))).filter((b) => b.length);
  const out = [];
  const active = buckets.slice(0, 3);
  let rest = buckets.slice(3);
  const r = rng(hash(S.uid + today()));
  active.forEach((b, i) => (active[i] = shuffle(b, r)));
  while (out.length < n && active.length) {
    for (let i = 0; i < active.length && out.length < n; i++) {
      out.push(active[i].shift());
      if (!active[i].length) { active.splice(i, 1); i--; if (rest.length) active.push(shuffle(rest.shift(), r)); }
    }
  }
  return out;
}
function fillWeak(n, exclude, typeFilter) {
  return Object.entries(S.attempts).filter(([id]) => C.questions[id] && !exclude.has(id) && typeFilter(C.questions[id].q))
    .sort((a, b) => a[1].last - b[1].last || a[1].c / a[1].n - b[1].c / b[1].n || a[1].ts - b[1].ts)
    .slice(0, n).map(([id]) => C.questions[id]);
}
function daily(minimum) {
  const typeFilter = minimum ? (q) => q.type === 'entry' || q.type === 'error' : (q) => q.type !== 'case';
  const total = minimum ? 3 : 10;
  const reviewWant = minimum ? 3 : 4;
  const due = dueReviews();
  const others = Object.keys(S.srs).filter((id) => !due.includes(id)).sort((a, b) => S.srs[a].due.localeCompare(S.srs[b].due));
  const review = [...due, ...others].filter((id) => C.questions[id] && typeFilter(C.questions[id].q)).slice(0, reviewWant).map((id) => ({ ...C.questions[id], review: true }));
  const used = new Set(review.map((x) => x.q.id));
  const fresh = frontierNew(total - review.length, used, typeFilter);
  fresh.forEach((x) => used.add(x.q.id));
  let items = [...fresh, ...review];
  if (items.length < total) items = items.concat(fillWeak(total - items.length, used, typeFilter));
  if (!items.length) return page("Today's 10", h('p', null, 'No questions available yet.'));
  const r = rng(hash(S.uid + today() + (minimum ? 'm' : 'd')));
  items = shuffle(items, r);
  runSession(minimum ? 'Minimum day' : "Today's 10", items, {
    back: '#/', daily: true, minimum,
    intro: minimum ? '3 journal entries. Finish them and today still counts for your streak.' : `${fresh.length} new + ${review.length} review questions. About 10 minutes.`,
  });
}

function review() {
  const due = dueReviews().filter((id) => C.questions[id]);
  const all = Object.keys(S.srs).filter((id) => C.questions[id]);
  const weak = weakTopics(10);
  page('Weak topics & review',
    h('p', { class: 'muted' }, 'Every wrong answer is scheduled to come back after 1, 2, 4, 7 and 15 days. Answer it right five times in a row and it graduates.'),
    h('div', { class: 'grid2' }, statCard('Due today', String(due.length), 'from spaced repetition'), statCard('In review queue', String(all.length), 'wrong answers being repeated')),
    all.length ? h('button', { class: 'btn primary block', onclick: () => runSession('Review', (due.length ? due : all).slice(0, 10).map((id) => ({ ...C.questions[id], review: true })), { back: '#/review', again: () => go('#/review') }) }, due.length ? `Review ${Math.min(10, due.length)} due questions →` : 'Practise your review queue →') : h('p', { class: 'note ok' }, 'Nothing to review — wrong answers will appear here.'),
    h('h2', null, 'Weak topics'),
    weak.length ? h('ul', { class: 'weak' }, weak.map(({ t, s, due: d }) => h('li', null,
      h('div', null, h('b', null, t.title), h('div', { class: 'small muted' }, `L${t.level} · accuracy ${pct(s.acc)} · ${d} in review`), bar(s.acc, s.acc < 0.5 ? 'bad' : '')),
      h('a', { class: 'btn small', href: t.custom ? `#/practice/${t.id}` : `#/topic/${t.id}` }, 'Fix →')))) : h('p', { class: 'muted' }, 'No weak topics yet. Practise a few topics first.'));
}

function runSession(title, items, opts = {}) {
  let idx = 0, right = 0;
  const results = [];
  const wrap = h('section', { class: 'page session' });
  view().replaceChildren(wrap);
  const head = h('div', { class: 'sess-head' });
  const body = h('div');
  const nav = h('div', { class: 'sess-nav' });
  wrap.append(head, opts.intro ? h('p', { class: 'muted small' }, opts.intro) : null, body, nav);
  const show = () => {
    const { q, topic, review: isReview } = items[idx];
    head.replaceChildren(h('a', { href: opts.back || '#/', class: 'icon-btn', 'aria-label': 'Exit' }, '✕'), h('div', { class: 'sess-title' }, h('b', null, title), h('span', { class: 'muted small' }, `${idx + 1} / ${items.length}${isReview ? ' · review' : ''}`)), h('span', { class: 'pill' }, `✓ ${right}`));
    head.append(bar(idx / items.length));
    const inst = instantiate(q, seedFor(q.id));
    nav.replaceChildren();
    const card = renderQuestion(inst, {
      coa: C.coa, mode: 'practice', topicTitle: topic.title,
      onResult: (r) => {
        record(q.id, r.correct, topic.id);
        if (r.correct) right++;
        results.push({ q, topic, correct: r.correct });
        head.querySelector('.pill').textContent = `✓ ${right}`;
        const last = idx === items.length - 1;
        nav.replaceChildren(h('button', { class: 'btn primary block', onclick: () => { if (last) finish(); else { idx++; show(); } } }, last ? 'Finish →' : 'Next question →'));
      },
    });
    body.replaceChildren(card.el);
    window.scrollTo(0, 0);
  };
  const finish = () => {
    if (opts.daily) markDay(results.length, !!opts.minimum);
    const si = streakInfo();
    const wrong = results.filter((r) => !r.correct);
    wrap.replaceChildren(h('h1', null, opts.daily ? (opts.minimum ? 'Minimum day done ✓' : "Today's 10 done ✓") : 'Session complete'),
      h('div', { class: 'score-ring' }, h('b', null, `${right}/${results.length}`), h('span', null, pct(results.length ? right / results.length : 0))),
      opts.daily ? h('p', { class: 'note ok' }, `🔥 ${si.streak}-day streak. ${si.streak > 1 ? 'Never miss twice!' : 'Come back tomorrow to build it.'}`) : null,
      wrong.length ? h('div', null, h('h2', null, 'Added to your review list'), h('ul', null, [...new Set(wrong.map((w) => w.topic.title))].map((x) => h('li', null, x)))) : h('p', null, 'Perfect round — nothing added to review.'),
      h('div', { class: 'row' }, opts.again ? h('button', { class: 'btn primary', onclick: opts.again }, 'Another round') : null, h('a', { class: 'btn', href: opts.back || '#/' }, 'Done')));
    updateChrome();
  };
  show();
}

// ---------------- progress ----------------
function progress() {
  const si = streakInfo();
  const levels = [1, 2, 3, 4, 5, 6].filter((n) => (C.byLevel[n] || []).length);
  const blocks = levels.map((n) => {
    const s = levelStats(n), open = unlocked(n), meta = levelMeta(n);
    const topics = C.byLevel[n];
    const untouched = topics.find((t) => topicStats(t).att === 0);
    const weakest = topics.map((t) => ({ t, s: topicStats(t) })).filter((x) => x.s.att).sort((a, b) => a.s.acc - b.s.acc)[0];
    const gapAtt = Math.max(0, s.need - s.att), gapAcc = Math.max(0, C.unlock.accuracy - s.acc);
    let next;
    if (!open) next = `Finish Level ${n - 1} first.`;
    else if (s.ready) next = n < 6 ? `Move on to Level ${n + 1}; revisit weak topics weekly.` : 'Take the mock test regularly and keep your streak.';
    else if (gapAtt > 0 && untouched) next = h('span', null, 'Start ', h('a', { href: `#/topic/${untouched.id}` }, untouched.title), '.');
    else if (weakest) next = h('span', null, 'Practise ', h('a', { href: `#/topic/${weakest.t.id}` }, weakest.t.title), ` (${pct(weakest.s.acc)}).`);
    else next = h('a', { href: `#/topic/${topics[0].id}` }, `Start ${topics[0].title}`);
    return h('div', { class: 'peec-card' + (open ? '' : ' locked') },
      h('h3', null, `L${n} · ${meta.title}`, open ? '' : ' 🔒'),
      h('div', { class: 'stgn' },
        h('div', null, h('span', { class: 'k' }, 'CURRENT STATUS'), h('span', null, s.att ? `${pct(s.acc)} accuracy on ${s.att}/${s.total} questions` : 'Not started')),
        h('div', null, h('span', { class: 'k' }, 'TARGET'), h('span', null, `${pct(C.unlock.accuracy)} on at least ${s.need} questions`)),
        h('div', null, h('span', { class: 'k' }, 'GAP'), h('span', null, s.ready ? 'None — complete ✓' : [gapAtt ? `${gapAtt} more questions` : null, gapAcc > 0 ? `+${Math.ceil(gapAcc * 100)} points accuracy` : null].filter(Boolean).join(' and ') || 'Almost there')),
        h('div', null, h('span', { class: 'k' }, 'NEXT ACTION'), h('span', null, next))),
      bar(s.att ? s.acc : 0, s.ready ? 'good' : ''));
  });
  const topicRows = builtInTopics().concat(customTopics()).map((t) => ({ t, s: topicStats(t) })).filter((x) => x.s.att);
  const weakest = weakTopics(5);
  page('Progress',
    h('div', { class: 'grid2' }, statCard('Current streak', `${si.streak} 🔥`, `Best ${si.best} days`), statCard('Days practised', String(si.total), si.doneToday ? 'Today ✓' : 'Not yet today'),
      statCard('Questions answered', String(Object.values(S.attempts).reduce((a, b) => a + b.n, 0)), `${Object.keys(S.attempts).length} different`),
      statCard('Mock tests', String(S.mocks.length), S.mocks.length ? `Best ${Math.max(...S.mocks.map((m) => m.score))}/100` : 'Not taken yet')),
    h('h2', null, 'By level'), blocks,
    h('h2', null, 'Weakest 5 topics'),
    weakest.length ? h('ol', { class: 'weak' }, weakest.map(({ t, s }) => h('li', null, h('div', null, h('b', null, t.title), h('div', { class: 'small muted' }, `${pct(s.acc)} accuracy`), bar(s.acc, 'bad')), h('a', { class: 'btn small', href: t.custom ? `#/practice/${t.id}` : `#/topic/${t.id}` }, 'Fix →')))) : h('p', { class: 'muted' }, 'None yet.'),
    h('h2', null, 'Accuracy by topic'),
    topicRows.length ? h('ul', { class: 'acc-rows' }, topicRows.map(({ t, s }) => h('li', null, h('div', { class: 'acc-row-head' }, h('span', null, `L${t.level} · ${t.title}`), h('b', null, pct(s.acc))), bar(s.acc, s.acc >= 0.8 ? 'good' : s.acc < 0.5 ? 'bad' : '')))) : h('p', { class: 'muted' }, 'Answer some questions to see your accuracy by topic.'),
    S.mocks.length ? h('div', null, h('h2', null, 'Mock test history'), h('ul', null, S.mocks.slice(-10).reverse().map((m) => h('li', null, `${new Date(m.ts).toLocaleDateString('en-IN')} — ${m.score}/100 (${m.correct}/${m.total})`)))) : null);
}

// ---------------- mock test ----------------
function mock() {
  const best = S.mocks.length ? Math.max(...S.mocks.map((m) => m.score)) : null;
  page('Mock test',
    h('p', { class: 'lead' }, 'A placement-style paper: 30 questions in 30 minutes, mixed across all six levels. No hints and no feedback until you submit. Auto-marked out of 100 with full solutions.'),
    h('ul', null, h('li', null, 'Question types: journal entries, MCQs, impact matrix, calculations, T-accounts, spot the error.'), h('li', null, 'Each question carries equal marks (100 ÷ 30). No negative marking.'), h('li', null, 'Wrong answers are added to your review list.'), h('li', null, 'Every attempt gets a fresh paper with new numbers.')),
    best != null ? h('p', { class: 'note' }, `Your best score so far: ${best}/100`) : null,
    h('button', { class: 'btn primary huge', onclick: startMock }, '⏱ Start the 30-minute test'));
}
function startMock() {
  const types = new Set(['mcq', 'entry', 'impact', 'numeric', 'taccount', 'error']);
  const r = rng(Date.now() >>> 0);
  let picked = [];
  const levels = [1, 2, 3, 4, 5, 6].filter((n) => (C.byLevel[n] || []).length);
  const per = Math.ceil(30 / levels.length);
  for (const n of levels) picked.push(...shuffle(qsOf(C.byLevel[n]).filter((x) => types.has(x.q.type)), r).slice(0, per));
  picked = shuffle(picked, r).slice(0, 30);
  const items = picked.map((x) => ({ ...x, inst: instantiate(x.q, (r() * 2 ** 32) >>> 0) }));
  const cards = items.map((it) => renderQuestion(it.inst, { coa: C.coa, mode: 'mock', topicTitle: `L${it.topic.level}` }));
  let idx = 0;
  const end = Date.now() + 30 * 60 * 1000;
  const wrap = h('section', { class: 'page session mock' });
  const timer = h('span', { class: 'timer' });
  const pal = h('div', { class: 'palette' });
  const body = h('div');
  view().replaceChildren(wrap);
  const prev = h('button', { class: 'btn', onclick: () => { if (idx > 0) { idx--; show(); } } }, '← Prev');
  const next = h('button', { class: 'btn primary', onclick: () => { if (idx < items.length - 1) { idx++; show(); } } }, 'Next →');
  const submitBtn = h('button', { class: 'btn danger block', onclick: () => { const left = cards.filter((c) => !c.answered()).length; if (confirm(left ? `${left} question(s) unanswered. Submit anyway?` : 'Submit the test?')) submit(); } }, 'Submit test');
  wrap.append(h('div', { class: 'sess-head' }, h('b', null, 'Mock test'), timer), pal, body, h('div', { class: 'row spread' }, prev, next), submitBtn);
  const show = () => {
    body.replaceChildren(h('p', { class: 'muted small' }, `Question ${idx + 1} of ${items.length}`), cards[idx].el);
    pal.replaceChildren(...cards.map((c, i) => h('button', { class: 'pal' + (i === idx ? ' cur' : '') + (c.answered() ? ' done' : ''), onclick: () => { idx = i; show(); } }, String(i + 1))));
    window.scrollTo(0, 0);
  };
  const tick = () => {
    const ms = end - Date.now();
    if (ms <= 0) { toast("Time's up — submitting."); submit(); return; }
    const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
    timer.textContent = `⏱ ${m}:${String(s).padStart(2, '0')}`;
    timer.classList.toggle('low', ms < 5 * 60000);
    pal.querySelectorAll('.pal').forEach((b, i) => b.classList.toggle('done', cards[i].answered()));
  };
  const iv = setInterval(tick, 1000); tick();
  cleanup = () => clearInterval(iv);
  let submitted = false;
  function submit() {
    if (submitted) return; submitted = true;
    clearInterval(iv); cleanup = null;
    const used = Math.round((30 * 60 * 1000 - Math.max(0, end - Date.now())) / 1000);
    const res = cards.map((c, i) => { const g = c.grade(); const correct = !g.incomplete && g.correct; record(items[i].q.id, correct, items[i].topic.id); return { g, correct }; });
    const correct = res.filter((x) => x.correct).length;
    const score = Math.round((correct * 100) / items.length);
    S.mocks.push({ ts: Date.now(), score, correct, total: items.length, secs: used }); save();
    const byLevel = {};
    items.forEach((it, i) => { const b = (byLevel[it.topic.level] ||= { c: 0, n: 0 }); b.n++; if (res[i].correct) b.c++; });
    wrap.replaceChildren(h('h1', null, 'Mock test result'),
      h('div', { class: 'score-ring' }, h('b', null, `${score}/100`), h('span', null, `${correct}/${items.length} correct · ${Math.floor(used / 60)}m ${used % 60}s`)),
      h('p', { class: 'note' }, score >= 80 ? 'Placement-ready on these topics. Keep practising daily.' : score >= 60 ? 'Good base. Review the solutions below and fix your weak topics.' : 'Work through the solutions and your weak-topics list, then try again.'),
      h('table', { class: 'imp-key' }, Object.entries(byLevel).map(([l, b]) => h('tr', null, h('td', null, `Level ${l} · ${levelMeta(+l).title}`), h('td', { class: 'num' }, `${b.c}/${b.n}`)))),
      h('h2', null, 'Full solutions'),
      items.map((it, i) => {
        cards[i].reveal();
        const g = res[i].g.incomplete ? { ...items[i], correct: false, issues: ['Not answered.'], answerNode: null } : res[i].g;
        const sol = h('details', { class: 'sol' + (res[i].correct ? ' right' : ' wrong') }, h('summary', null, `${res[i].correct ? '✓' : '✗'} Q${i + 1}. ${it.inst.q.slice(0, 90)}${it.inst.q.length > 90 ? '…' : ''}`), cards[i].el);
        if (res[i].g.incomplete) { const tmp = cards[i].solution({ correct: false, issues: ['Not answered.'] }); sol.append(tmp); } else sol.append(cards[i].solution(g));
        return sol;
      }),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: startMock }, 'Take another test'), h('a', { class: 'btn', href: '#/review' }, 'Review mistakes')));
    window.scrollTo(0, 0);
    updateChrome();
  }
  show();
}

// ---------------- interview mode ----------------
function interview(levelFilter) {
  const all = [];
  for (const t of C.topics) for (const c of t.concepts || []) (c.interview || []).forEach((iv, i) => all.push({ iv, t, id: `${c.id}#${i}` }));
  const lf = levelFilter ? +levelFilter : 0;
  const list = all.filter((x) => !lf || x.t.level === lf);
  const flagged = all.filter((x) => S.interview[x.id] === 'review');
  const order = shuffle(list, rng(Date.now() >>> 0));
  let i = 0;
  const box = h('div');
  const show = () => {
    const { iv, t, id } = order[i];
    const ta = h('textarea', { rows: 5, placeholder: 'Type your answer, or think it through out loud. Try: Point → Explanation → Example → Conclusion.' });
    const reveal = h('button', { class: 'btn primary block' }, 'Reveal model answer');
    const out = h('div');
    reveal.onclick = () => {
      reveal.remove();
      out.append(interviewAnswer(iv, true), h('div', { class: 'row' },
        h('button', { class: 'btn good', onclick: () => { S.interview[id] = 'got'; save(); toast('Marked as nailed ✓'); nextQ(); } }, '✓ I nailed it'),
        h('button', { class: 'btn', onclick: () => { S.interview[id] = 'review'; save(); toast('Added to revise list'); nextQ(); } }, '↻ Revise later')),
        reportLink(`interview ${id}`, iv.q));
    };
    box.replaceChildren(h('div', { class: 'q-card' }, h('div', { class: 'q-meta' }, h('span', { class: 'chip' }, `L${t.level}`), h('span', { class: 'muted small' }, t.title), h('span', { class: 'muted small' }, `${i + 1}/${order.length}`)), h('h2', { class: 'iv-q' }, '🎤 ' + iv.q), ta, reveal, out));
  };
  const nextQ = () => { i = (i + 1) % order.length; show(); window.scrollTo(0, 0); };
  page('Interview mode',
    h('p', { class: 'muted' }, 'Answer like you would in a placement interview, then compare with the model answer and the cross-questions interviewers usually follow up with.'),
    h('div', { class: 'chips' }, h('a', { class: 'chip' + (!lf ? ' sel' : ''), href: '#/interview' }, 'All'), [1, 2, 3, 4, 5, 6].filter((n) => all.some((x) => x.t.level === n)).map((n) => h('a', { class: 'chip' + (lf === n ? ' sel' : ''), href: `#/interview/${n}` }, `L${n}`))),
    flagged.length ? h('details', { class: 'flagged' }, h('summary', null, `Revise list (${flagged.length})`), flagged.map((x) => interviewAnswer(x.iv))) : null,
    order.length ? box : h('p', null, 'No interview questions here yet.'),
    order.length ? h('button', { class: 'btn ghost block', onclick: nextQ }, 'Skip → next question') : null);
  if (order.length) show();
}

// ---------------- reference ----------------
function reference(sub, arg) {
  if (sub === 'golden') return goldenRules();
  if (sub === 'coa') return chartOfAccounts();
  if (sub === 'glossary') return glossary();
  if (sub === 'cheats') return cheatSheets();
  if (sub === 'summary') return summary(+arg || 1);
  page('Reference',
    h('div', { class: 'tiles' },
      tile('#/ref/golden', '⚖', 'Golden rules chart', 'Traditional and modern rules side by side'),
      tile('#/ref/coa', '🗂', 'Chart of accounts', `${RAW.accounts.length} accounts with type, group and synonyms`),
      tile('#/ref/cheats', '✎', 'Entry cheat sheets', 'Key entries for every topic'),
      tile('#/ref/glossary', '🔤', 'Glossary', 'Every abbreviation written in full')),
    h('h2', null, 'Printable one-page summaries'),
    h('div', { class: 'chips' }, [1, 2, 3, 4, 5, 6].filter((n) => (C.byLevel[n] || []).length).map((n) => h('a', { class: 'chip', href: `#/ref/summary/${n}` }, `L${n} ${levelMeta(n).title}`))),
    reportLink('reference section', ''));
}
function goldenRules() {
  const row = (...c) => h('tr', null, c.map((x) => h('td', null, x)));
  page('Golden rules chart',
    h('h2', null, 'Traditional (golden) rules'),
    h('table', { class: 'ref-table' }, h('thead', null, h('tr', null, h('th', null, 'Type of account'), h('th', null, 'Examples'), h('th', null, 'Debit'), h('th', null, 'Credit'))),
      h('tbody', null,
        row('Personal', 'Debtors, creditors, bank, capital, outstanding/prepaid items', 'The receiver', 'The giver'),
        row('Real', 'Cash, machinery, furniture, goodwill, stock', 'What comes in', 'What goes out'),
        row('Nominal', 'Rent, salary, interest, commission, discount', 'All expenses and losses', 'All incomes and gains'))),
    h('h2', null, 'Modern (accounting equation) rules'),
    h('table', { class: 'ref-table' }, h('thead', null, h('tr', null, h('th', null, 'Account type'), h('th', null, 'Increase'), h('th', null, 'Decrease'), h('th', null, 'Normal balance'))),
      h('tbody', null, row('Asset', 'Debit', 'Credit', 'Debit'), row('Expense / loss', 'Debit', 'Credit', 'Debit'), row('Liability', 'Credit', 'Debit', 'Credit'), row('Capital (equity)', 'Credit', 'Debit', 'Credit'), row('Income / gain', 'Credit', 'Debit', 'Credit'))),
    h('h2', null, 'Side by side'),
    h('table', { class: 'ref-table' }, h('thead', null, h('tr', null, h('th', null, 'Transaction'), h('th', null, 'Golden rule view'), h('th', null, 'Modern view'), h('th', null, 'Entry'))),
      h('tbody', null,
        row('Paid rent in cash', 'Rent nominal → Dr expense; Cash real → Cr goes out', 'Expense ↑ Dr; Asset ↓ Cr', 'Rent A/c Dr / To Cash A/c'),
        row('Received cash from debtor', 'Cash real → Dr comes in; Debtor personal → Cr giver', 'Asset ↑ Dr; Asset ↓ Cr', 'Cash A/c Dr / To Debtor A/c'),
        row('Bought goods on credit', 'Purchases nominal → Dr; Supplier personal → Cr giver', 'Expense ↑ Dr; Liability ↑ Cr', 'Purchases A/c Dr / To Creditor A/c'),
        row('Owner introduced capital', 'Cash real → Dr; Owner personal → Cr giver', 'Asset ↑ Dr; Capital ↑ Cr', 'Cash A/c Dr / To Capital A/c'),
        row('Interest received', 'Bank personal → Dr receiver; Interest nominal → Cr income', 'Asset ↑ Dr; Income ↑ Cr', 'Bank A/c Dr / To Interest Income A/c'))),
    h('button', { class: 'btn', onclick: () => window.print() }, '🖨 Print'));
}
function chartOfAccounts() {
  const q = h('input', { type: 'search', class: 'search', placeholder: 'Search accounts or synonyms', 'aria-label': 'Search chart of accounts' });
  const out = h('div');
  const groups = ['asset', 'liability', 'capital', 'income', 'expense', 'summary', 'suspense'];
  const names = { asset: 'Assets', liability: 'Liabilities', capital: 'Capital / equity', income: 'Income', expense: 'Expenses', summary: 'Summary accounts', suspense: 'Suspense' };
  const render = () => {
    const s = q.value.trim().toLowerCase();
    out.replaceChildren(...groups.map((g) => {
      const items = Object.values(C.coa).filter((a) => a.type === g && (!s || [a.name, a.id, ...(a.syn || [])].some((x) => x.toLowerCase().includes(s))));
      if (!items.length) return '';
      return h('div', null, h('h2', null, names[g]), h('ul', { class: 'coa' }, items.map((a) => h('li', null,
        h('div', { class: 'coa-head' }, h('b', null, a.name), h('span', { class: 'chip t-' + a.type }, a.golden || '')),
        h('div', { class: 'small muted' }, a.group, ' · normal balance: ', ['asset', 'expense'].includes(a.type) ? (a.note?.includes('Contra') || a.note?.includes('Credit =') ? 'see note' : 'Debit') : a.type === 'suspense' ? 'either' : (a.note?.includes('Contra') ? 'Debit' : 'Credit')),
        a.syn ? h('div', { class: 'small' }, 'Also accepted: ', a.syn.join(', ')) : null,
        a.note ? h('div', { class: 'small note-inline' }, a.note) : null))));
    }));
  };
  q.addEventListener('input', render); render();
  page('Chart of accounts', h('p', { class: 'muted' }, 'Every account used in the questions. In the entry builder you can search by any synonym — "Bank" finds "Bank A/c", "Accounts payable" finds Creditors.'), q, out);
}
function glossary() {
  const q = h('input', { type: 'search', class: 'search', placeholder: 'Search, e.g. NAV, DTL, ROU', 'aria-label': 'Search glossary' });
  const out = h('dl', { class: 'gloss' });
  const items = RAW.glossary.slice().sort((a, b) => a.term.localeCompare(b.term));
  const render = () => { const s = q.value.trim().toLowerCase(); out.replaceChildren(...items.filter((g) => !s || (g.term + g.full + g.meaning).toLowerCase().includes(s)).flatMap((g) => [h('dt', null, h('b', null, g.term), ' — ', g.full), h('dd', null, g.meaning)])); };
  q.addEventListener('input', render); render();
  page('Glossary', q, out);
}
function cheatSheets() {
  page('Entry cheat sheets', [1, 2, 3, 4, 5, 6].filter((n) => (C.byLevel[n] || []).length).map((n) => h('div', null, h('h2', null, `L${n} · ${levelMeta(n).title}`),
    C.byLevel[n].map((t) => h('details', { class: 'cheat' }, h('summary', null, t.title), h('ul', null, (t.cheats || []).map((x) => h('li', null, x))), h('a', { href: `#/topic/${t.id}`, class: 'small' }, 'Open lesson →'))))));
}
function summary(n) {
  const meta = levelMeta(n);
  page(null, h('div', { class: 'print-page' },
    h('div', { class: 'print-head' }, h('h1', null, `Journal Lab · Level ${n}: ${meta.title}`), h('p', null, meta.blurb)),
    h('div', { class: 'print-cols' }, (C.byLevel[n] || []).map((t) => h('div', { class: 'print-topic' }, h('h3', null, t.title), h('p', { class: 'small' }, t.summary), h('ul', null, (t.cheats || []).map((x) => h('li', null, x)))))),
    h('p', { class: 'small muted' }, 'journal-lab · Built by Pranay')),
    h('div', { class: 'row no-print' }, h('button', { class: 'btn primary', onclick: () => window.print() }, '🖨 Print / Save as PDF'), h('a', { class: 'btn', href: '#/ref' }, 'Back')));
}

// ---------------- settings ----------------
function applyTheme() {
  const t = S.settings.theme;
  document.documentElement.dataset.theme = t === 'auto' ? '' : t;
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#0f172a';
}
function settings() {
  const themeSel = h('div', { class: 'chips' }, ['auto', 'light', 'dark', 'sepia', 'contrast'].map((t) => h('button', { class: 'chip' + (S.settings.theme === t ? ' sel' : ''), onclick: () => { S.settings.theme = t; save(); applyTheme(); route(); } }, { auto: 'Auto', light: 'Light', dark: 'Dark', sepia: 'Sepia', contrast: 'High contrast' }[t])));
  const toggle = (label, key, help) => h('label', { class: 'toggle' }, h('input', { type: 'checkbox', checked: !!S.settings[key], onchange: (e) => { S.settings[key] = e.target.checked; save(); toast('Saved'); } }), h('span', null, h('b', null, label), h('small', null, help)));
  page('Settings',
    h('h2', null, 'Appearance'), themeSel,
    h('h2', null, 'Learning'),
    toggle('Hinglish hints', 'hinglish', 'Show a one-line Hinglish hint under each simple explanation.'),
    toggle('Unlock all levels', 'unlockAll', 'Skip the 80% rule (for revision if you already know the basics).'),
    h('h2', null, 'Backup your progress'),
    h('p', { class: 'muted small' }, 'Progress is saved only in this browser. Export it to move to another phone or browser.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn', onclick: () => download(`journal-lab-progress-${today()}.json`, exportProgress()) }, '⤓ Export progress'),
      h('button', { class: 'btn', onclick: async () => { const txt = await pickFile(); if (!txt) return; try { importProgress(txt); buildContent(); applyTheme(); toast('Progress imported ✓'); route(); } catch (e) { toast(e.message, 4000); } } }, '⤒ Import progress')),
    h('h2', null, 'Import your own question bank'),
    h('p', { class: 'muted small' }, 'Load a JSON file of questions (e.g. your fund-accounting set). Every question is validated — entries must balance and accounts must exist (or be defined in the file). ', h('a', { href: `${REPO}#import-your-own-question-bank`, target: '_blank', rel: 'noopener' }, 'See the format.')),
    h('button', { class: 'btn', onclick: importBank }, '⤒ Import question bank'),
    (S.custom || []).length ? h('ul', { class: 'banks' }, S.custom.map((t, i) => h('li', null, h('span', null, `${t.title} — ${t.questions.length} questions`), h('button', { class: 'btn small danger', onclick: () => { if (confirm(`Remove "${t.title}"?`)) { S.custom.splice(i, 1); save(); buildContent(); route(); } } }, 'Remove')))) : null,
    h('h2', null, 'App'),
    showInstall() ? h('button', { class: 'btn primary', onclick: installFlow }, '⤓ Install Journal Lab') : h('p', { class: 'muted small' }, 'Installed, or install is not offered by this browser.'),
    h('p', { class: 'muted small' }, `Version ${document.documentElement.dataset.version || 'dev'} · ${Object.keys(C.questions).length} questions`),
    h('button', { class: 'btn danger', onclick: () => { if (confirm('Delete all progress on this device? Export a backup first if unsure.')) { resetProgress(); toast('Progress reset'); route(); } } }, 'Reset progress'));
}

// Lenient importer for user question banks.
function normalizeBank(json, fileTitle) {
  const toTopics = (x) => {
    if (Array.isArray(x)) return x.length && x[0] && Array.isArray(x[0].questions) ? x : [{ title: fileTitle, questions: x }];
    if (x && Array.isArray(x.topics)) return x.topics.map((t) => ({ accounts: x.accounts, ...t }));
    if (x && Array.isArray(x.questions)) return [x];
    throw new Error('Could not find a "questions" array in this file.');
  };
  const topics = toTopics(json);
  const stamp = Date.now().toString(36);
  const report = { ok: 0, bad: [] };
  const out = [];
  topics.forEach((tp, ti) => {
    const newAccs = [];
    const coa = { ...C.coa };
    for (const a of tp.accounts || []) if (a && a.id && a.name) { const acc = { type: 'asset', ...a }; coa[acc.id] = acc; newAccs.push(acc); }
    const norm = (s) => String(s || '').toLowerCase().replace(/\ba\/c\b|\baccount\b/g, '').replace(/[^a-z0-9%]+/g, ' ').trim();
    const byName = new Map();
    for (const a of Object.values(coa)) for (const n of [a.id, a.name, ...(a.syn || [])]) if (!byName.has(norm(n))) byName.set(norm(n), a.id);
    const guessType = (n) => /payable|liabil|loan|borrow|creditor|advance from|received in advance|provision|deferred tax liab|redemption|distribution/.test(n) ? 'liability'
      : /capital|equity|reserve|premium|drawings/.test(n) ? 'capital' : /income|revenue|sales|gain|received|earned|dividend|interest income/.test(n) ? 'income'
        : /expense|fee|cost|loss|salary|rent|charges|depreciation|purchases/.test(n) ? 'expense' : 'asset';
    const resolve = (name) => {
      const k = norm(name);
      if (coa[name]) return name;
      if (byName.has(k)) return byName.get(k);
      const id = 'x_' + k.replace(/ /g, '_').slice(0, 40);
      if (!coa[id]) { const acc = { id, name: String(name).replace(/\s*a\/c\s*$/i, '') + ' A/c', type: guessType(k), group: 'Imported', golden: '' }; coa[id] = acc; newAccs.push(acc); byName.set(k, id); }
      return id;
    };
    const lineOf = (l) => {
      if (typeof l === 'string') { const m = /^\s*(dr|cr)\s+(.+?)\s+([\d.,+\-*/() A-Za-z_]+)$/i.exec(l); if (!m) throw new Error('bad line ' + l); return `${m[1].toLowerCase()} ${resolve(m[2])} ${m[3].replace(/,/g, '')}`; }
      const acc = resolve(l.acc || l.account || l.name || l.ledger);
      const dr = l.dr ?? l.debit, cr = l.cr ?? l.credit;
      const side = l.side ? String(l.side).toLowerCase().slice(0, 2) : dr != null && dr !== '' && Number(dr) !== 0 ? 'dr' : 'cr';
      const amt = l.amt ?? l.amount ?? (side === 'dr' ? dr : cr);
      return `${side} ${acc} ${String(amt).replace(/,/g, '')}`;
    };
    const qs = [];
    (tp.questions || []).forEach((raw, qi) => {
      try {
        const q = { ...raw };
        q.q = raw.q ?? raw.question ?? raw.prompt ?? raw.text;
        q.explain = raw.explain ?? raw.explanation ?? raw.reason ?? raw.solution ?? raw.rationale;
        const lines = raw.lines ?? raw.entry ?? raw.journal ?? raw.answerLines;
        if (lines && !raw.options) { q.type = raw.type === 'error' ? 'error' : 'entry'; q.lines = (Array.isArray(lines) ? lines : lines.lines).map(lineOf); if (raw.wrong) q.wrong = raw.wrong.map(lineOf); if (raw.alts) q.alts = raw.alts.map((a) => a.map(lineOf)); }
        else if (raw.options || raw.choices) {
          q.type = 'mcq'; q.options = (raw.options || raw.choices).map(String);
          const ans = raw.answer ?? raw.correct ?? raw.correctAnswer;
          q.answer = typeof ans === 'number' ? ans : /^[A-Fa-f]$/.test(String(ans)) ? 'abcdef'.indexOf(String(ans).toLowerCase()) : q.options.findIndex((o) => o.trim().toLowerCase() === String(ans).trim().toLowerCase());
        } else if (raw.type === 'numeric' || typeof raw.answer === 'number') { q.type = 'numeric'; q.answer = raw.answer; }
        q.id = `u${stamp}-${ti}-${raw.id ?? qi}`;
        delete q.question; delete q.prompt; delete q.text; delete q.explanation; delete q.entry; delete q.journal;
        const errs = validateQuestion(q, coa, `Q${qi + 1}`);
        if (errs.length) report.bad.push(errs[0]); else { qs.push(q); report.ok++; }
      } catch (e) { report.bad.push(`Q${qi + 1}: ${e.message}`); }
    });
    if (qs.length) out.push({ id: `custom-${stamp}-${ti}`, level: Math.min(6, Math.max(1, +tp.level || 6)), order: 900 + ti, title: tp.title || fileTitle, summary: tp.summary || 'Imported question bank', accounts: newAccs.filter((a) => !C.coa[a.id]), concepts: [], questions: qs });
  });
  return { topics: out, report };
}
async function importBank() {
  const txt = await pickFile();
  if (!txt) return;
  let json;
  try { json = JSON.parse(txt); } catch (e) { return toast('That file is not valid JSON: ' + e.message, 5000); }
  let res;
  try { res = normalizeBank(json, 'My question bank'); } catch (e) { return toast(e.message, 5000); }
  if (res.topics.length) { S.custom.push(...res.topics); save(); buildContent(); }
  sheet('Import result', h('div', null,
    h('p', null, h('b', null, `${res.report.ok} question(s) imported.`), res.report.bad.length ? ` ${res.report.bad.length} skipped:` : ''),
    res.report.bad.length ? h('ul', { class: 'issues' }, res.report.bad.slice(0, 40).map((x) => h('li', null, x))) : null,
    res.report.ok ? h('a', { class: 'btn primary', href: '#/learn', onclick: () => document.querySelector('.sheet-wrap')?.remove() }, 'Open "My question bank" →') : null), { onClose: () => route() });
}

// ---------------- boot ----------------
async function boot() {
  applyTheme();
  try {
    const res = await fetch('content.json', { cache: 'no-cache' });
    RAW = await res.json();
  } catch {
    $('#app').replaceChildren(h('div', { class: 'page' }, h('h1', null, 'Could not load lessons'), h('p', null, 'Check your connection and reload.')));
    return;
  }
  buildContent();
  shell();
  window.addEventListener('hashchange', route);
  route();
  registerSW();
}
boot();
