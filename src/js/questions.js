// Question widgets: entry builder, MCQ, impact matrix, numeric, T-account,
// spot-the-error and case chain. Each returns { el, grade() }.
import { fmt, parseAmount, totals, gradeEntry, impactOf, caseAnswers, ledgerOf, IMPACT_CATS } from './engine.js';
import { h, toast, sheet, entryTable, reportLink, rupee } from './ui.js';

const TYPE_LABEL = { entry: 'Journal entry', mcq: 'Multiple choice', impact: 'Impact matrix', numeric: 'Calculate', taccount: 'T-account', error: 'Spot the error', case: 'Case chain' };
const CAT_LABEL = { asset: 'Assets', liability: 'Liabilities', capital: 'Capital / equity', income: 'Income', expense: 'Expenses' };
const ARROW = { up: '↑', down: '↓', none: '—' };
const ARROW_WORD = { up: 'increase', down: 'decrease', none: 'no effect' };

// ---------------- account picker ----------------
function scoreAcc(a, q) {
  if (!q) return 1;
  const texts = [a.name, ...(a.syn || []), a.id.replace(/_/g, ' ')].map((s) => s.toLowerCase());
  let best = 0;
  for (const t of texts) {
    const base = t.replace(/\s*a\/c\b/g, '').trim();
    if (t === q || base === q) best = Math.max(best, 100);
    else if (t.startsWith(q) || base.startsWith(q)) best = Math.max(best, 60);
    else if (t.split(/[\s/()&–-]+/).some((w) => w.startsWith(q))) best = Math.max(best, 40);
    else if (t.includes(q)) best = Math.max(best, 20);
  }
  return best;
}
export function pickAccount(coa, onPick) {
  const list = Object.values(coa);
  const input = h('input', { type: 'search', class: 'search', placeholder: 'Search accounts — e.g. bank, GST, rent', autocomplete: 'off', 'aria-label': 'Search accounts' });
  const ul = h('ul', { class: 'acc-list' });
  let close;
  const render = () => {
    const q = input.value.trim().toLowerCase().replace(/\s*a\/c$/, '');
    const items = list.map((a) => ({ a, s: scoreAcc(a, q) })).filter((x) => x.s > 0)
      .sort((x, y) => y.s - x.s || x.a.name.localeCompare(y.a.name)).slice(0, 60);
    ul.replaceChildren(...items.map(({ a }) => {
      const syn = q && (a.syn || []).find((s) => s.toLowerCase().includes(q));
      return h('li', null, h('button', { class: 'acc-item', onclick: () => { close(); onPick(a.id); } },
        h('span', { class: 'acc-name' }, a.name), syn ? h('span', { class: 'acc-syn' }, '= ' + syn) : null,
        h('span', { class: 'chip t-' + a.type }, a.type)));
    }));
    if (!items.length) ul.append(h('li', { class: 'muted pad' }, 'No account found. Try another word (e.g. "payable", "receivable").'));
  };
  input.addEventListener('input', render);
  render();
  close = sheet('Choose an account', [input, ul]);
  setTimeout(() => input.focus(), 50);
}

// ---------------- entry builder ----------------
export function entryBuilder(coa, { rows = 2, withNarration = true } = {}) {
  const state = [];
  const body = h('div', { class: 'eb-rows' });
  const tot = h('div', { class: 'eb-totals' });
  const narr = withNarration ? h('input', { class: 'narr-input', type: 'text', placeholder: 'Narration (optional): Being…', 'aria-label': 'Narration' }) : null;
  let locked = false;
  const refresh = () => {
    const t = totals(state.map((r) => ({ side: r.side, amt: parseAmount(r.amt) || 0 })));
    const diff = Math.abs(t.dr - t.cr);
    tot.replaceChildren(h('span', null, 'Dr ', h('b', null, rupee(t.dr))), h('span', null, 'Cr ', h('b', null, rupee(t.cr))),
      h('span', { class: diff < 0.005 && t.dr > 0 ? 'ok' : 'warn' }, diff < 0.005 && t.dr > 0 ? '✓ Balanced' : `Difference ${rupee(diff)}`));
  };
  const addRow = (side) => {
    const r = { side, acc: null, amt: '' };
    state.push(r);
    const sideBtn = h('button', { class: 'side ' + side, 'aria-label': 'Toggle debit or credit' }, side === 'dr' ? 'Dr' : 'Cr');
    sideBtn.onclick = () => { if (locked) return; r.side = r.side === 'dr' ? 'cr' : 'dr'; sideBtn.textContent = r.side === 'dr' ? 'Dr' : 'Cr'; sideBtn.className = 'side ' + r.side; refresh(); };
    const accBtn = h('button', { class: 'acc-btn empty' }, 'Choose account ▾');
    accBtn.onclick = () => { if (locked) return; pickAccount(coa, (id) => { r.acc = id; accBtn.textContent = coa[id].name; accBtn.classList.remove('empty'); }); };
    const amt = h('input', { class: 'amt', inputmode: 'decimal', placeholder: '₹ amount', 'aria-label': 'Amount' });
    amt.addEventListener('input', () => { r.amt = amt.value; refresh(); });
    amt.addEventListener('blur', () => { const v = parseAmount(amt.value); if (isFinite(v)) amt.value = fmt(v); });
    const del = h('button', { class: 'icon-btn del', 'aria-label': 'Remove line' }, '✕');
    const row = h('div', { class: 'eb-row' }, sideBtn, accBtn, amt, del);
    del.onclick = () => { if (locked || state.length <= 2) return; state.splice(state.indexOf(r), 1); row.remove(); refresh(); };
    body.append(row);
    refresh();
  };
  for (let i = 0; i < rows; i++) addRow(i === 0 ? 'dr' : 'cr');
  const addBtn = h('button', { class: 'btn ghost small' }, '+ Add line');
  addBtn.onclick = () => { if (!locked) addRow(state.filter((r) => r.side === 'dr').length > state.filter((r) => r.side === 'cr').length ? 'cr' : 'dr'); };
  const el = h('div', { class: 'eb' }, body, h('div', { class: 'eb-actions' }, addBtn), tot, narr);
  return {
    el,
    getLines: () => state.filter((r) => r.acc || r.amt).map((r) => ({ side: r.side, acc: r.acc, amt: parseAmount(r.amt) })),
    validate() {
      const lines = state.filter((r) => r.acc || r.amt);
      if (lines.length < 2) return 'An entry needs at least one debit and one credit.';
      if (lines.some((r) => !r.acc)) return 'Choose an account for every line.';
      if (lines.some((r) => !(parseAmount(r.amt) > 0))) return 'Enter a positive amount on every line.';
      const t = totals(lines.map((r) => ({ side: r.side, amt: parseAmount(r.amt) })));
      if (!t.dr || !t.cr) return 'You need both a debit and a credit.';
      if (Math.abs(t.dr - t.cr) > 0.005) return `Debits (${rupee(t.dr)}) must equal credits (${rupee(t.cr)}).`;
      return null;
    },
    lock() { locked = true; el.classList.add('locked'); el.querySelectorAll('input,button').forEach((b) => (b.disabled = true)); },
  };
}

// ---------------- solution / feedback ----------------
function solution(inst, ctx, result) {
  const kids = [];
  kids.push(h('div', { class: 'verdict ' + (result.correct ? 'right' : 'wrong') }, result.correct ? '✓ Correct' : '✗ Not quite'));
  if (result.issues?.length) kids.push(h('ul', { class: 'issues' }, result.issues.map((i) => h('li', null, i))));
  if (result.answerNode) kids.push(h('div', { class: 'answer' }, h('div', { class: 'label' }, 'Correct answer'), result.answerNode));
  kids.push(h('div', { class: 'explain' }, h('div', { class: 'label' }, 'Why'), h('p', null, inst.explain)));
  if (inst.usgaap) kids.push(h('p', { class: 'usgaap' }, h('b', null, 'US GAAP: '), inst.usgaap));
  kids.push(reportLink(`question ${inst.id}`, `Question: ${inst.q}\nCorrect answer shown: ${result.answerText || ''}\nExplanation: ${inst.explain}`));
  return h('div', { class: 'feedback' }, kids);
}
const linesText = (lines, coa) => lines.map((l) => `${l.side === 'dr' ? '' : 'To '}${coa[l.acc]?.name || l.acc}${l.side === 'dr' ? ' Dr' : ''} ${fmt(l.amt)}`).join('; ');

// ---------------- widgets ----------------
function mcq(inst, ctx) {
  let chosen = null;
  const btns = inst.options.map((o, i) => h('button', { class: 'opt', onclick: () => choose(i) }, h('span', { class: 'opt-key' }, 'ABCDEF'[i]), h('span', null, o)));
  const el = h('div', { class: 'opts' }, btns);
  const api = {
    el,
    answered: () => chosen != null,
    grade() {
      if (chosen == null) return { incomplete: true, msg: 'Pick an option.' };
      const correct = chosen === inst.answer;
      return { correct, issues: correct ? [] : [`You chose: ${inst.options[chosen]}`], answerNode: h('p', null, inst.options[inst.answer]), answerText: inst.options[inst.answer], user: inst.options[chosen] };
    },
    reveal() { btns.forEach((b, i) => { b.disabled = true; if (i === inst.answer) b.classList.add('right'); else if (i === chosen) b.classList.add('wrong'); }); },
  };
  function choose(i) {
    chosen = i;
    btns.forEach((b, j) => b.classList.toggle('sel', j === i));
    if (ctx.mode === 'practice') ctx.check();
  }
  return api;
}

function entry(inst, ctx) {
  const eb = entryBuilder(ctx.coa, { rows: Math.max(2, Math.min(4, inst.lines.length)) });
  return {
    el: eb.el,
    answered: () => !eb.validate(),
    grade() {
      const v = eb.validate();
      if (v) return { incomplete: true, msg: v };
      const g = gradeEntry(eb.getLines(), inst, ctx.coa);
      return { correct: g.correct, issues: g.issues, answerNode: entryTable(inst.lines, ctx.coa, inst.narration, { party: inst.words }), answerText: linesText(inst.lines, ctx.coa) };
    },
    reveal: () => eb.lock(),
  };
}

function impact(inst, ctx) {
  const key = impactOf(inst.lines, ctx.coa);
  const choice = {};
  const rows = IMPACT_CATS.map((c) => {
    const btns = ['up', 'down', 'none'].map((v) => h('button', { class: 'imp-btn', 'aria-label': `${CAT_LABEL[c]}: ${ARROW_WORD[v]}`, onclick: () => { choice[c] = v; btns.forEach((b, i) => b.classList.toggle('sel', ['up', 'down', 'none'][i] === v)); } }, ARROW[v]));
    return { c, btns, row: h('div', { class: 'imp-row' }, h('span', { class: 'imp-label' }, CAT_LABEL[c]), h('div', { class: 'imp-btns' }, btns)) };
  });
  const el = h('div', { class: 'impact' }, h('p', { class: 'muted small' }, 'Net effect on each element of A = L + C + Income − Expenses.'), rows.map((r) => r.row));
  return {
    el,
    answered: () => IMPACT_CATS.every((c) => choice[c]),
    grade() {
      if (!IMPACT_CATS.every((c) => choice[c])) return { incomplete: true, msg: 'Choose ↑, ↓ or — for all five rows.' };
      const issues = IMPACT_CATS.filter((c) => choice[c] !== key[c]).map((c) => `${CAT_LABEL[c]}: ${ARROW_WORD[key[c]]}, not ${ARROW_WORD[choice[c]]}.`);
      const node = h('div', null, h('table', { class: 'imp-key' }, IMPACT_CATS.map((c) => h('tr', null, h('td', null, CAT_LABEL[c]), h('td', { class: 'arrow ' + key[c] }, ARROW[key[c]])))),
        h('div', { class: 'label' }, 'Underlying entry'), entryTable(inst.lines, ctx.coa, null, { party: inst.words }));
      return { correct: !issues.length, issues, answerNode: node, answerText: IMPACT_CATS.map((c) => `${CAT_LABEL[c]} ${ARROW[key[c]]}`).join(', ') };
    },
    reveal() { rows.forEach((r) => r.btns.forEach((b, i) => { b.disabled = true; if (['up', 'down', 'none'][i] === key[r.c]) b.classList.add('right'); })); },
  };
}

function numericInput(placeholder = '₹ amount') {
  return h('input', { class: 'amt big', inputmode: 'decimal', placeholder, 'aria-label': 'Your answer' });
}
function numeric(inst, ctx) {
  const inp = numericInput(inst.unit === '₹' ? '₹ amount' : 'Answer');
  if (ctx.mode === 'practice') inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ctx.check(); });
  return {
    el: h('div', { class: 'numeric' }, inp, inst.unit && inst.unit !== '₹' ? h('span', { class: 'unit' }, inst.unit) : null),
    answered: () => isFinite(parseAmount(inp.value)),
    grade() {
      const v = parseAmount(inp.value);
      if (!isFinite(v)) return { incomplete: true, msg: 'Enter a number (commas are fine).' };
      const correct = Math.abs(v - inst.answerValue) <= inst.tolerance;
      const ans = (inst.unit === '₹' ? '₹' : '') + fmt(inst.answerValue) + (inst.unit && inst.unit !== '₹' ? ' ' + inst.unit : '');
      return { correct, issues: correct ? [] : [`You entered ${fmt(v)}.`], answerNode: h('p', { class: 'big-ans' }, ans), answerText: ans };
    },
    reveal() { inp.disabled = true; },
  };
}

function tAccountView(name, opening, postings, closing) {
  const dr = [], cr = [];
  if (opening) (opening.side === 'dr' ? dr : cr).push([opening.side === 'dr' ? 'To Balance b/d' : 'By Balance b/d', opening.amt]);
  for (const p of postings) (p.side === 'dr' ? dr : cr).push([p.text, p.amt]);
  if (closing && closing.amt > 0) (closing.side === 'dr' ? cr : dr).push([closing.side === 'dr' ? 'By Balance c/d' : 'To Balance c/d', closing.amt, true]);
  const col = (items, label) => h('div', { class: 't-side' }, h('div', { class: 't-head' }, label), items.map(([t, a, bold]) => h('div', { class: 't-item' + (bold ? ' cd' : '') }, h('span', null, t), h('span', { class: 'num' }, fmt(a)))));
  return h('div', { class: 't-acc' }, h('div', { class: 't-title' }, name), h('div', { class: 't-body' }, col(dr, 'Dr'), col(cr, 'Cr')));
}
function taccount(inst, ctx) {
  const inp = numericInput('Closing balance ₹');
  let side = null;
  const sideBtns = ['dr', 'cr'].map((s) => h('button', { class: 'imp-btn wide', onclick: () => { side = s; sideBtns.forEach((b, i) => b.classList.toggle('sel', ['dr', 'cr'][i] === s)); } }, s === 'dr' ? 'Debit balance' : 'Credit balance'));
  const name = ctx.coa[inst.account]?.name || inst.account;
  const el = h('div', null, tAccountView(name, inst.opening, inst.postings), h('div', { class: 't-answer' }, h('label', { class: 'muted small' }, 'Closing balance'), inp, h('div', { class: 'imp-btns' }, sideBtns)));
  return {
    el,
    answered: () => isFinite(parseAmount(inp.value)) && side,
    grade() {
      const v = parseAmount(inp.value);
      if (!isFinite(v) || (!side && v !== 0)) return { incomplete: true, msg: 'Enter the balance and choose Debit or Credit.' };
      const correct = Math.abs(v - inst.answerValue) <= 1 && (inst.answerValue === 0 || side === inst.answerSide);
      const txt = `${rupee(inst.answerValue)} ${inst.answerSide === 'dr' ? 'debit' : 'credit'} balance`;
      return { correct, issues: correct ? [] : [`You said ${rupee(v)} ${side === 'dr' ? 'debit' : 'credit'}.`], answerNode: h('div', null, h('p', { class: 'big-ans' }, txt), tAccountView(name, inst.opening, inst.postings, { side: inst.answerSide, amt: inst.answerValue })), answerText: txt };
    },
    reveal() { inp.disabled = true; sideBtns.forEach((b) => (b.disabled = true)); },
  };
}

function spotError(inst, ctx) {
  let chosen = null;
  const kids = [];
  let setBtns = [];
  if (inst.set) {
    kids.push(h('p', { class: 'step-label' }, 'Step 1 — tap the wrong entry'));
    setBtns = inst.set.map((s, i) => h('button', { class: 'set-item', onclick: () => { chosen = i; setBtns.forEach((b, j) => b.classList.toggle('sel', j === i)); } },
      h('div', { class: 'set-text' }, `${i + 1}. ${s.text}`), entryTable(s.lines, ctx.coa, null, { party: inst.words })));
    kids.push(h('div', { class: 'set' }, setBtns));
    kids.push(h('p', { class: 'step-label' }, 'Step 2 — write the correct entry for that transaction'));
  } else {
    kids.push(h('div', { class: 'wrong-entry' }, h('div', { class: 'label' }, 'Entry passed'), entryTable(inst.wrong, ctx.coa, null, { party: inst.words })));
    kids.push(h('p', { class: 'step-label' }, 'Write the correct entry'));
  }
  const eb = entryBuilder(ctx.coa, { rows: Math.max(2, Math.min(4, inst.lines.length)) });
  kids.push(eb.el);
  return {
    el: h('div', null, kids),
    answered: () => !eb.validate() && (!inst.set || chosen != null),
    grade() {
      if (inst.set && chosen == null) return { incomplete: true, msg: 'First tap the entry you think is wrong.' };
      const v = eb.validate();
      if (v) return { incomplete: true, msg: v };
      const g = gradeEntry(eb.getLines(), inst, ctx.coa);
      const issues = [...g.issues];
      let ok = g.correct;
      if (inst.set && chosen !== inst.bad) { ok = false; issues.unshift(`The wrong entry was no. ${inst.bad + 1}, not no. ${chosen + 1}.`); }
      return { correct: ok, issues, answerNode: entryTable(inst.lines, ctx.coa, inst.narration, { party: inst.words }), answerText: (inst.set ? `Entry ${inst.bad + 1} is wrong. ` : '') + linesText(inst.lines, ctx.coa) };
    },
    reveal() { eb.lock(); setBtns.forEach((b, i) => { b.disabled = true; if (i === inst.bad) b.classList.add('wrong'); }); },
  };
}

function caseChain(inst, ctx) {
  const wrap = h('div', { class: 'case' });
  let stepIdx = 0, right = 0;
  const total = inst.steps.length;
  const stepsBox = h('div', { class: 'case-steps' });
  wrap.append(h('p', { class: 'muted small' }, `Journalise ${total} transactions, then use your ledger and trial balance to answer the final questions. Each entry is checked as you go; the correct entry is always posted.`), stepsBox);
  const next = () => {
    if (stepIdx >= total) return finale();
    const st = inst.steps[stepIdx];
    const eb = entryBuilder(ctx.coa, { rows: Math.max(2, Math.min(4, st.lines.length)), withNarration: false });
    const fb = h('div');
    const btn = h('button', { class: 'btn primary' }, 'Check entry');
    const card = h('div', { class: 'case-step' }, h('div', { class: 'step-label' }, `Transaction ${stepIdx + 1} of ${total}`), h('p', { class: 'q-text' }, st.q), eb.el, fb, btn);
    btn.onclick = () => {
      const v = eb.validate();
      if (v) return toast(v);
      const g = gradeEntry(eb.getLines(), { lines: st.lines }, ctx.coa);
      if (g.correct) right++;
      eb.lock(); btn.remove();
      fb.replaceChildren(h('div', { class: 'verdict small ' + (g.correct ? 'right' : 'wrong') }, g.correct ? '✓ Correct' : '✗ Not quite'), g.issues.length ? h('ul', { class: 'issues' }, g.issues.map((i) => h('li', null, i))) : null, entryTable(st.lines, ctx.coa, st.narration, { party: inst.words }));
      stepIdx++;
      const nb = h('button', { class: 'btn primary' }, stepIdx >= total ? 'Go to ledger & trial balance →' : 'Next transaction →');
      nb.onclick = () => { nb.remove(); next(); };
      card.append(nb);
      nb.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    stepsBox.append(card);
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const finale = () => {
    const net = ledgerOf(inst.steps);
    const rows = Object.entries(net).filter(([, v]) => Math.abs(v) > 0.004);
    const tb = h('table', { class: 'je tb' }, h('thead', null, h('tr', null, h('th', null, 'Ledger account'), h('th', { class: 'num' }, 'Dr ₹'), h('th', { class: 'num' }, 'Cr ₹'))),
      h('tbody', null, rows.map(([acc, v]) => h('tr', null, h('td', null, ctx.coa[acc]?.name || acc), h('td', { class: 'num' }, v > 0 ? fmt(v) : ''), h('td', { class: 'num' }, v < 0 ? fmt(-v) : '')))));
    const answers = caseAnswers(inst, ctx.coa);
    const inputs = answers.map((a) => ({ a, inp: numericInput('₹') }));
    const fb = h('div');
    const btn = h('button', { class: 'btn primary' }, 'Check answers');
    const tbWrap = h('details', { class: 'tb-details' }, h('summary', null, 'Show my ledger balances (trial balance without totals)'), tb);
    const card = h('div', { class: 'case-step' }, h('div', { class: 'step-label' }, 'Final step — ledger → trial balance → results'), tbWrap,
      inputs.map(({ a, inp }) => h('label', { class: 'case-ask' }, h('span', null, a.label), inp)), fb, btn);
    btn.onclick = () => {
      const vals = inputs.map(({ inp }) => parseAmount(inp.value));
      if (vals.some((v) => !isFinite(v))) return toast('Answer every question (enter a loss as a negative number).');
      let askRight = 0;
      const issues = [];
      inputs.forEach(({ a }, i) => { if (Math.abs(vals[i] - a.value) <= 1) askRight++; else issues.push(`${a.label}: ₹${fmt(a.value)}, not ₹${fmt(vals[i])}.`); });
      btn.remove();
      inputs.forEach(({ inp }) => (inp.disabled = true));
      const score = (right + askRight) / (total + answers.length);
      const result = { correct: score >= 0.8, issues: [`Entries correct: ${right}/${total}. Final answers correct: ${askRight}/${answers.length}.`, ...issues],
        answerNode: h('div', null, h('table', { class: 'imp-key' }, answers.map((a) => h('tr', null, h('td', null, a.label), h('td', { class: 'num' }, '₹' + fmt(a.value))))), tbWrap.cloneNode(true)),
        answerText: answers.map((a) => `${a.label}: ${fmt(a.value)}`).join('; ') };
      fb.replaceChildren(solution(inst, ctx, result));
      ctx.onResult(result);
    };
    stepsBox.append(card);
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  next();
  return { el: wrap, selfChecking: true, answered: () => false, grade: () => ({ incomplete: true, msg: 'Finish the case chain step by step.' }), reveal() {} };
}

const WIDGETS = { mcq, entry, impact, numeric, taccount, error: spotError, case: caseChain };

// Render a full question card.
// ctx: { coa, mode: 'practice'|'mock', onResult(result), topicTitle }
export function renderQuestion(inst, ctx) {
  const fb = h('div', { class: 'fb-slot', 'aria-live': 'polite' });
  let done = false;
  const local = { ...ctx };
  const w = WIDGETS[inst.type](inst, local);
  const checkBtn = h('button', { class: 'btn primary block' }, 'Check');
  local.check = () => {
    if (done) return;
    const r = w.grade();
    if (r.incomplete) return toast(r.msg);
    done = true;
    w.reveal();
    checkBtn.remove();
    fb.replaceChildren(solution(inst, ctx, r));
    ctx.onResult && ctx.onResult(r);
    setTimeout(() => fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60);
  };
  checkBtn.onclick = local.check;
  const showCheck = ctx.mode === 'practice' && !w.selfChecking && inst.type !== 'mcq';
  const card = h('div', { class: 'q-card' },
    h('div', { class: 'q-meta' }, h('span', { class: 'chip' }, TYPE_LABEL[inst.type]), ctx.topicTitle ? h('span', { class: 'muted small' }, ctx.topicTitle) : null),
    inst.title ? h('h3', null, inst.title) : null,
    h('p', { class: 'q-text' }, inst.q),
    inst.hint && ctx.mode === 'practice' ? h('details', { class: 'hint' }, h('summary', null, 'Hint'), h('p', null, inst.hint)) : null,
    w.el, showCheck ? checkBtn : null, fb);
  return { el: card, grade: () => w.grade(), answered: () => w.answered(), reveal: () => w.reveal(), solution: (r) => solution(inst, ctx, r) };
}
