// Journal Lab engine — pure functions shared by the browser app and the Node
// validation script (scripts/validate.mjs). No DOM access in this file.

export const TYPES = ['asset', 'liability', 'capital', 'income', 'expense', 'summary', 'suspense'];
export const IMPACT_CATS = ['asset', 'liability', 'capital', 'income', 'expense'];
export const QTYPES = ['entry', 'mcq', 'impact', 'numeric', 'taccount', 'error', 'case'];

const CUSTOMERS = ['Sharma Traders', 'Mehta & Sons', 'Iyer Enterprises', 'Gupta Stores', 'Reddy Agencies', 'Khan Brothers', 'Patel Textiles', 'Nair & Co.', 'Banerjee Distributors', 'Kulkarni Retail', 'Singh Electricals', 'Joshi Pharma', 'Bose Furnishings', 'Thakur Motors'];
const SUPPLIERS = ['Agarwal Wholesale', 'Desai Suppliers', 'Rao Industries', 'Verma Paper Mills', 'Chopra Steel', 'Menon Foods', 'Bhatt Packaging', 'Saxena Hardware', 'Pillai Exports', 'Malhotra Fabrics', 'Ghosh Chemicals', 'Kapoor Plastics'];
const OWNERS = ['Rohan', 'Priya', 'Arjun', 'Sneha', 'Karan', 'Ananya', 'Vikram', 'Isha', 'Aditya', 'Meera', 'Farhan', 'Kavya'];
const BANKS = ['HDFC Bank', 'State Bank of India', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank', 'Bank of Baroda'];
const COMPANIES = ['Sunrise Ltd', 'Vedant Industries Ltd', 'Lotus Technologies Ltd', 'Narmada Cements Ltd', 'Kaveri Foods Ltd', 'Aravalli Motors Ltd', 'Sahyadri Pharma Ltd'];
const FUNDS = ['Ganga Growth Fund', 'Himalaya Opportunities Fund', 'Deccan Value Fund', 'Konkan Credit Fund', 'Indus Equity Fund'];
const MONTHS = ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March'];

// ---------- random ----------
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function shuffle(arr, r = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------- numbers ----------
export const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
export function fmt(n) {
  if (typeof n !== 'number' || !isFinite(n)) return String(n);
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}
export function parseAmount(s) {
  if (typeof s === 'number') return s;
  const t = String(s ?? '').replace(/[₹,\s]/g, '');
  if (t === '' || !/^-?\d*\.?\d+$/.test(t)) return NaN;
  return parseFloat(t);
}

// ---------- tiny safe expression evaluator ----------
const FN = {
  round: (x, d = 0) => { const f = 10 ** d; return Math.round((x + Number.EPSILON) * f) / f; },
  floor: Math.floor, ceil: Math.ceil, min: Math.min, max: Math.max, abs: Math.abs, pow: Math.pow,
};
export function evalExpr(src, vars = {}) {
  if (typeof src === 'number') return src;
  const s = String(src);
  let i = 0;
  const err = (m) => new Error(`Expression "${s}": ${m}`);
  const peek = () => { while (s[i] === ' ') i++; return s[i]; };
  const primary = () => {
    const c = peek();
    if (c === '(') { i++; const v = expr(); if (peek() !== ')') throw err('expected )'); i++; return v; }
    let m = /^\d+(\.\d+)?/.exec(s.slice(i));
    if (m) { i += m[0].length; return parseFloat(m[0]); }
    m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i));
    if (m) {
      i += m[0].length;
      const name = m[0];
      if (peek() === '(') {
        i++;
        const args = [];
        if (peek() !== ')') { args.push(expr()); while (peek() === ',') { i++; args.push(expr()); } }
        if (peek() !== ')') throw err('expected )');
        i++;
        if (!FN[name]) throw err('unknown function ' + name);
        return FN[name](...args);
      }
      if (!(name in vars)) throw err('unknown variable ' + name);
      if (typeof vars[name] !== 'number') throw err('variable ' + name + ' is not a number');
      return vars[name];
    }
    throw err('unexpected ' + (c ?? 'end'));
  };
  const unary = () => { const c = peek(); if (c === '-') { i++; return -unary(); } if (c === '+') { i++; return unary(); } return primary(); };
  const term = () => { let v = unary(); for (;;) { const c = peek(); if (c === '*') { i++; v *= unary(); } else if (c === '/') { i++; v /= unary(); } else return v; } };
  const expr = () => { let v = term(); for (;;) { const c = peek(); if (c === '+') { i++; v += term(); } else if (c === '-') { i++; v -= term(); } else return v; } };
  const v = expr();
  if (peek() !== undefined) throw err('unexpected ' + peek());
  return v;
}

// ---------- templates ----------
export function fill(text, vars, words) {
  if (text == null) return text;
  return String(text).replace(/\{(=?)([^{}]+)\}/g, (all, eq, key) => {
    if (eq) return fmt(round2(evalExpr(key, vars)));
    if (key in vars) return typeof vars[key] === 'number' ? fmt(vars[key]) : String(vars[key]);
    if (key in words) return words[key];
    return all;
  });
}

export function parseLine(l) {
  if (typeof l === 'string') {
    const m = /^\s*(dr|cr)\s+([a-z0-9_]+)\s+(.+?)\s*$/i.exec(l);
    if (!m) throw new Error('Bad entry line "' + l + '" (use: "dr account_id amount")');
    return { side: m[1].toLowerCase(), acc: m[2], amt: m[3] };
  }
  return { side: String(l.side || '').toLowerCase(), acc: l.acc || l.account, amt: l.amt ?? l.amount };
}

function makeWords(r) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const m = Math.floor(r() * 11);
  const d1 = 1 + Math.floor(r() * 20);
  const d2 = d1 + 1 + Math.floor(r() * (27 - d1));
  const yr = m < 9 ? 2025 : 2026;
  const customer = pick(CUSTOMERS);
  let supplier = pick(SUPPLIERS);
  return {
    customer, party: customer, supplier, owner: pick(OWNERS), bank: pick(BANKS), company: pick(COMPANIES),
    fund: pick(FUNDS), month: MONTHS[m], date: `${d1} ${MONTHS[m]} ${yr}`, date2: `${d2} ${MONTHS[m]} ${yr}`,
    year: String(yr), fy: '2025-26',
  };
}

function makeVars(spec, r) {
  const vars = {};
  for (const [k, s] of Object.entries(spec || {})) {
    if (Array.isArray(s)) {
      const [min, max, step = 1] = s;
      const n = Math.floor((max - min) / step + 1e-9) + 1;
      vars[k] = round2(min + Math.floor(r() * n) * step);
    } else if (s && typeof s === 'object' && Array.isArray(s.pick)) {
      vars[k] = s.pick[Math.floor(r() * s.pick.length)];
    } else {
      vars[k] = evalExpr(s, vars);
    }
  }
  return vars;
}

function instLines(lines, vars) {
  return (lines || []).map((l) => {
    const p = parseLine(l);
    return { side: p.side, acc: p.acc, amt: round2(evalExpr(p.amt, vars)) };
  });
}

const isTF = (opts) => opts.length === 2 && /^true$/i.test(opts[0]) && /^false$/i.test(opts[1]);

// Build a concrete, randomised instance of a question for one learner.
export function instantiate(q, seed = 1) {
  const r = rng(seed);
  const words = makeWords(r);
  const vars = makeVars(q.vars, r);
  const T = (s) => fill(s, vars, words);
  const inst = { id: q.id, type: q.type, raw: q, vars, words, q: T(q.q), explain: T(q.explain), usgaap: T(q.usgaap), hint: T(q.hint) };
  if (q.narration) inst.narration = T(q.narration);
  if (q.type === 'mcq') {
    const opts = q.options.map((o, i) => ({ text: T(o), i }));
    const order = q.fixed || isTF(q.options) ? opts : shuffle(opts, r);
    inst.options = order.map((o) => o.text);
    inst.answer = order.findIndex((o) => o.i === q.answer);
  }
  if (q.lines) inst.lines = instLines(q.lines, vars);
  if (q.alts) inst.alts = q.alts.map((a) => instLines(a, vars));
  if (q.wrong) inst.wrong = instLines(q.wrong, vars);
  if (q.set) inst.set = q.set.map((s) => ({ text: T(s.text), lines: instLines(s.lines, vars) }));
  if (q.type === 'error' && q.set) inst.bad = q.bad;
  if (q.type === 'numeric') { inst.answerValue = round2(evalExpr(q.answer, vars)); inst.unit = q.unit ?? '₹'; inst.tolerance = q.tolerance ?? 1; }
  if (q.type === 'taccount') {
    inst.account = q.account;
    inst.opening = q.opening ? { side: q.opening[0], amt: round2(evalExpr(q.opening[1], vars)) } : null;
    inst.postings = q.postings.map((p) => ({ side: p[0], text: T(p[1]), amt: round2(evalExpr(p[2], vars)) }));
    const b = tBalance(inst.opening, inst.postings);
    inst.answerValue = b.amt; inst.answerSide = b.side;
  }
  if (q.type === 'case') {
    inst.title = T(q.title);
    inst.steps = q.steps.map((s) => ({ q: T(s.q), lines: instLines(s.lines, vars), narration: T(s.narration) }));
    inst.ask = q.ask || [{ kind: 'tb' }, { kind: 'profit' }];
  }
  return inst;
}

// ---------- maths on entries ----------
export function totals(lines) {
  let dr = 0, cr = 0;
  for (const l of lines) { if (l.side === 'dr') dr += Number(l.amt) || 0; else cr += Number(l.amt) || 0; }
  return { dr: round2(dr), cr: round2(cr) };
}
const canon = (acc, coa) => (coa[acc] && coa[acc].same) || acc;
function netMap(lines, coa) {
  const m = new Map();
  for (const l of lines) {
    const k = canon(l.acc, coa);
    m.set(k, round2((m.get(k) || 0) + (l.side === 'dr' ? 1 : -1) * Number(l.amt)));
  }
  for (const [k, v] of m) if (Math.abs(v) < 0.005) m.delete(k);
  return m;
}
function compareEntry(user, key, coa, tol) {
  const u = netMap(user, coa), k = netMap(key, coa);
  const issues = [];
  for (const [acc, v] of k) {
    const name = coa[acc]?.name || acc;
    if (!u.has(acc)) { issues.push(`Missing: ${name} should be ${v > 0 ? 'debited' : 'credited'} ₹${fmt(Math.abs(v))}.`); continue; }
    const uv = u.get(acc);
    if (Math.sign(uv) !== Math.sign(v)) issues.push(`Wrong side: ${name} should be ${v > 0 ? 'debited' : 'credited'}, not ${uv > 0 ? 'debited' : 'credited'}.`);
    else if (Math.abs(uv - v) > tol) issues.push(`Wrong amount: ${name} should be ₹${fmt(Math.abs(v))}, not ₹${fmt(Math.abs(uv))}.`);
  }
  for (const [acc] of u) if (!k.has(acc)) issues.push(`Not needed: ${coa[acc]?.name || acc} does not belong in this entry.`);
  return issues;
}
export function gradeEntry(user, inst, coa, tol = 1) {
  const keys = [inst.lines, ...(inst.alts || [])];
  let best = null;
  for (const key of keys) {
    const issues = compareEntry(user, key, coa, tol);
    if (!issues.length) return { correct: true, issues: [] };
    if (!best || issues.length < best.length) best = issues;
  }
  return { correct: false, issues: best };
}

export function impactOf(lines, coa) {
  const d = { asset: 0, liability: 0, capital: 0, income: 0, expense: 0 };
  for (const l of lines) {
    const t = coa[l.acc]?.type;
    if (!(t in d)) continue;
    const normalDr = t === 'asset' || t === 'expense';
    d[t] += (l.side === 'dr' ? 1 : -1) * (normalDr ? 1 : -1) * l.amt;
  }
  const out = {};
  for (const c of IMPACT_CATS) out[c] = Math.abs(d[c]) < 0.005 ? 'none' : d[c] > 0 ? 'up' : 'down';
  return out;
}

export function tBalance(opening, postings) {
  let dr = 0, cr = 0;
  if (opening) { if (opening.side === 'dr') dr += opening.amt; else cr += opening.amt; }
  for (const p of postings) { if (p.side === 'dr') dr += p.amt; else cr += p.amt; }
  const b = round2(dr - cr);
  return { amt: Math.abs(b), side: b >= 0 ? 'dr' : 'cr', dr: round2(dr), cr: round2(cr) };
}

export function ledgerOf(steps) {
  const net = {};
  for (const s of steps) for (const l of s.lines) net[l.acc] = round2((net[l.acc] || 0) + (l.side === 'dr' ? l.amt : -l.amt));
  return net;
}
export function caseAnswers(inst, coa) {
  const net = ledgerOf(inst.steps);
  const tb = round2(Object.values(net).filter((v) => v > 0).reduce((a, b) => a + b, 0));
  let profit = 0;
  for (const [acc, v] of Object.entries(net)) {
    const t = coa[acc]?.type;
    if (t === 'income' || t === 'expense') profit -= v;
  }
  profit = round2(profit);
  return inst.ask.map((a) => {
    if (a.kind === 'tb') return { label: 'Trial balance total (each side)', value: tb };
    if (a.kind === 'profit') return { label: 'Net profit for the period (enter a loss as negative)', value: profit };
    const v = net[a.account] || 0;
    return { label: `Closing balance of ${coa[a.account]?.name || a.account} (${v >= 0 ? 'Dr' : 'Cr'})`, value: Math.abs(v) };
  });
}

// ---------- content assembly ----------
export function indexContent(content) {
  const coa = {};
  for (const a of content.accounts) coa[a.id] = a;
  const topics = content.topics.slice().sort((a, b) => a.level - b.level || a.order - b.order);
  const questions = {};
  for (const t of topics) for (const q of t.questions || []) questions[q.id] = { q, topic: t };
  return { ...content, coa, topics, questions };
}

// ---------- validation ----------
const SEEDS = 40;
function nonEmpty(s, min = 1) { return typeof s === 'string' && s.trim().length >= min; }

function checkLines(lines, coa, where, errs, { balance = true, allowedTypes } = {}) {
  if (!Array.isArray(lines) || lines.length < 2) { errs.push(`${where}: needs at least 2 lines`); return; }
  for (const l of lines) {
    if (l.side !== 'dr' && l.side !== 'cr') errs.push(`${where}: side must be dr or cr`);
    if (!coa[l.acc]) errs.push(`${where}: account "${l.acc}" is not in the chart of accounts`);
    else if (allowedTypes && !allowedTypes.includes(coa[l.acc].type)) errs.push(`${where}: account "${l.acc}" (${coa[l.acc].type}) cannot be used here`);
    if (!(typeof l.amt === 'number' && isFinite(l.amt) && l.amt > 0)) errs.push(`${where}: amount for "${l.acc}" is not a positive number (${l.amt})`);
  }
  if (balance) {
    const t = totals(lines);
    if (Math.abs(t.dr - t.cr) > 0.01) errs.push(`${where}: debits ₹${fmt(t.dr)} ≠ credits ₹${fmt(t.cr)}`);
    if (!t.dr || !t.cr) errs.push(`${where}: needs both a debit and a credit`);
  }
}

function leftover(s) { return typeof s === 'string' && (/\{[^{}]*\}/.test(s) || /NaN|undefined/.test(s)); }

export function validateQuestion(q, coa, where) {
  const errs = [];
  if (!nonEmpty(q.id)) errs.push(`${where}: missing id`);
  if (!QTYPES.includes(q.type)) { errs.push(`${where}: unknown type "${q.type}"`); return errs; }
  if (!nonEmpty(q.q, 5)) errs.push(`${where}: missing question text`);
  if (!nonEmpty(q.explain, 15)) errs.push(`${where}: missing explanation (every question needs one)`);
  if (q.type === 'mcq') {
    if (!Array.isArray(q.options) || q.options.length < 2) errs.push(`${where}: MCQ needs 2+ options`);
    else if (new Set(q.options).size !== q.options.length) errs.push(`${where}: duplicate options`);
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= (q.options || []).length) errs.push(`${where}: answer index out of range`);
  }
  if (['entry', 'error', 'impact'].includes(q.type) && !q.lines) errs.push(`${where}: missing lines`);
  if (q.type === 'error' && !q.wrong && !q.set) errs.push(`${where}: spot-the-error needs "wrong" or "set"`);
  if (q.type === 'numeric' && q.answer == null) errs.push(`${where}: numeric needs "answer"`);
  if (q.type === 'taccount' && (!coa[q.account] || !Array.isArray(q.postings) || !q.postings.length)) errs.push(`${where}: T-account needs a valid account and postings`);
  if (q.type === 'case' && (!Array.isArray(q.steps) || q.steps.length < 3)) errs.push(`${where}: case chain needs 3+ steps`);
  if (errs.length) return errs;

  const seen = new Set();
  for (let s = 1; s <= SEEDS; s++) {
    let inst;
    try { inst = instantiate(q, s * 7919); } catch (e) { errs.push(`${where}: ${e.message}`); break; }
    const e2 = [];
    for (const k of ['q', 'explain', 'narration', 'usgaap', 'hint']) if (leftover(inst[k])) e2.push(`${where}: unresolved placeholder or NaN in ${k}: "${inst[k]}"`);
    if (inst.options) inst.options.forEach((o) => { if (leftover(o)) e2.push(`${where}: unresolved placeholder in option "${o}"`); });
    if (inst.options && new Set(inst.options).size !== inst.options.length) e2.push(`${where}: options collide after randomising (${inst.options.join(' | ')})`);
    if (q.type === 'entry' || q.type === 'error') {
      checkLines(inst.lines, coa, where + ' correct entry', e2);
      (inst.alts || []).forEach((a, i) => checkLines(a, coa, `${where} alt ${i + 1}`, e2));
    }
    if (q.type === 'error') {
      if (inst.wrong) {
        checkLines(inst.wrong, coa, where + ' wrong entry', e2, { balance: false });
        if (!e2.length && gradeEntry(inst.wrong, inst, coa).correct) e2.push(`${where}: the "wrong" entry is actually correct`);
      }
      if (inst.set) {
        if (!Number.isInteger(q.bad) || q.bad < 0 || q.bad >= inst.set.length) e2.push(`${where}: "bad" index out of range`);
        inst.set.forEach((it, i) => checkLines(it.lines, coa, `${where} set[${i}]`, e2, { balance: i !== q.bad }));
      }
    }
    if (q.type === 'impact') checkLines(inst.lines, coa, where, e2, { allowedTypes: IMPACT_CATS });
    if (q.type === 'numeric' && !(isFinite(inst.answerValue))) e2.push(`${where}: answer is not a number`);
    if (q.type === 'taccount') {
      inst.postings.forEach((p) => { if (!(p.amt > 0)) e2.push(`${where}: posting amount not positive`); if (p.side !== 'dr' && p.side !== 'cr') e2.push(`${where}: posting side must be dr/cr`); });
    }
    if (q.type === 'case') {
      inst.steps.forEach((st, i) => checkLines(st.lines, coa, `${where} step ${i + 1}`, e2));
      inst.ask.forEach((a) => { if (!['tb', 'profit', 'balance'].includes(a.kind) || (a.kind === 'balance' && !coa[a.account])) e2.push(`${where}: bad ask ${JSON.stringify(a)}`); });
      if (!e2.length) caseAnswers(inst, coa).forEach((a) => { if (!isFinite(a.value)) e2.push(`${where}: case answer not finite`); });
    }
    for (const m of e2) if (!seen.has(m)) { seen.add(m); errs.push(m); }
    if (errs.length) break;
    if (!q.vars) break; // static question: one pass is enough
  }
  return errs;
}

export function validateConcept(c, coa, where) {
  const errs = [];
  for (const k of ['id', 'title', 'simple', 'technical', 'example', 'why']) if (!nonEmpty(c[k])) errs.push(`${where}: concept missing "${k}"`);
  if (c.entry) {
    try { checkLines(instLines(c.entry.lines, {}), coa, where + ' entry', errs); } catch (e) { errs.push(`${where}: ${e.message}`); }
    if (!nonEmpty(c.entry.narration)) errs.push(`${where}: concept entry needs a narration`);
  }
  (c.interview || []).forEach((iv, i) => {
    for (const k of ['q', 'point', 'explanation', 'example', 'conclusion']) if (!nonEmpty(iv[k])) errs.push(`${where} interview ${i + 1}: missing "${k}"`);
    (iv.cross || []).forEach((x, j) => { if (!nonEmpty(x.q) || !nonEmpty(x.a)) errs.push(`${where} interview ${i + 1} cross ${j + 1}: needs q and a`); });
  });
  return errs;
}

export function validateContent(content) {
  const errs = [];
  const coa = {};
  for (const a of content.accounts || []) {
    if (!a.id || !a.name) errs.push(`chart of accounts: entry missing id/name ${JSON.stringify(a)}`);
    if (coa[a.id]) errs.push(`chart of accounts: duplicate id "${a.id}"`);
    if (!TYPES.includes(a.type)) errs.push(`chart of accounts: "${a.id}" has invalid type "${a.type}"`);
    coa[a.id] = a;
  }
  for (const a of content.accounts || []) if (a.same && !coa[a.same]) errs.push(`chart of accounts: "${a.id}".same points to unknown "${a.same}"`);
  const ids = new Set(), tids = new Set();
  const stats = { topics: 0, concepts: 0, questions: 0, interview: 0, byLevel: {}, byType: {} };
  for (const t of content.topics || []) {
    const tw = `topic ${t.id}`;
    if (!t.id || tids.has(t.id)) errs.push(`${tw}: missing or duplicate topic id`);
    tids.add(t.id);
    if (!Number.isInteger(t.level) || t.level < 1 || t.level > 6) errs.push(`${tw}: level must be 1-6`);
    if (!nonEmpty(t.title)) errs.push(`${tw}: missing title`);
    stats.topics++;
    for (const c of t.concepts || []) { errs.push(...validateConcept(c, coa, `${tw} / concept ${c.id}`)); stats.concepts++; stats.interview += (c.interview || []).length; }
    for (const q of t.questions || []) {
      if (ids.has(q.id)) errs.push(`${tw}: duplicate question id "${q.id}"`);
      ids.add(q.id);
      errs.push(...validateQuestion(q, coa, `${tw} / ${q.id}`));
      stats.questions++;
      stats.byLevel[t.level] = (stats.byLevel[t.level] || 0) + 1;
      stats.byType[q.type] = (stats.byType[q.type] || 0) + 1;
    }
  }
  for (const g of content.glossary || []) if (!nonEmpty(g.term) || !nonEmpty(g.full)) errs.push(`glossary: entry needs term and full form ${JSON.stringify(g)}`);
  return { errors: errs, stats };
}
