// Small DOM helpers — no framework.
import { fmt, totals } from './engine.js';

export const REPO = 'https://github.com/PRANAYRAJPUT321/Journal-lab';

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value' || k === 'checked') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : String(kid));
  }
  return el;
}

export const $ = (sel, root = document) => root.querySelector(sel);

export function toast(msg, ms = 2600) {
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, ms);
}

export function sheet(title, body, { onClose } = {}) {
  const close = () => { wrap.remove(); document.removeEventListener('keydown', esc); onClose && onClose(); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  const wrap = h('div', { class: 'sheet-wrap', onclick: (e) => { if (e.target === wrap) close(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'sheet-head' }, h('h2', null, title), h('button', { class: 'icon-btn', 'aria-label': 'Close', onclick: close }, '✕')),
      h('div', { class: 'sheet-body' }, body)));
  document.addEventListener('keydown', esc);
  document.body.append(wrap);
  return close;
}

export const rupee = (n) => '₹' + fmt(n);

// Journal entry table: Dr lines first, then "To" credit lines, then narration.
export function entryTable(lines, coa, narration, { party } = {}) {
  const name = (acc) => {
    const n = coa[acc]?.name || acc;
    if (party && acc === 'debtors' && party.customer) return `${party.customer} A/c (Debtor)`;
    if (party && acc === 'creditors' && party.supplier) return `${party.supplier} A/c (Creditor)`;
    return n;
  };
  const drs = lines.filter((l) => l.side === 'dr');
  const crs = lines.filter((l) => l.side === 'cr');
  const t = totals(lines);
  return h('table', { class: 'je' },
    h('thead', null, h('tr', null, h('th', null, 'Particulars'), h('th', { class: 'num' }, 'Dr ₹'), h('th', { class: 'num' }, 'Cr ₹'))),
    h('tbody', null,
      drs.map((l) => h('tr', null, h('td', null, name(l.acc), h('span', { class: 'dr-tag' }, ' Dr')), h('td', { class: 'num' }, fmt(l.amt)), h('td', null, ''))),
      crs.map((l) => h('tr', null, h('td', { class: 'to' }, 'To ' + name(l.acc)), h('td', null, ''), h('td', { class: 'num' }, fmt(l.amt)))),
      narration ? h('tr', { class: 'narr' }, h('td', { colspan: 3 }, '(' + narration.replace(/^\(|\)$/g, '') + ')')) : null),
    lines.length > 2 ? h('tfoot', null, h('tr', null, h('td', null, 'Total'), h('td', { class: 'num' }, fmt(t.dr)), h('td', { class: 'num' }, fmt(t.cr)))) : null);
}

export function reportLink(label, context) {
  const title = `Mistake report: ${label}`;
  const body = `**Where:** ${label}\n\n**What I saw:**\n${context || ''}\n\n**What I think is wrong:**\n\n\n**Correct version (if you know it):**\n`;
  const url = `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body.slice(0, 6000))}`;
  return h('a', { class: 'report', href: url, target: '_blank', rel: 'noopener' }, '⚑ Report a mistake');
}

export function download(filename, text, type = 'application/json') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: filename });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

export function pickFile(accept = '.json,application/json') {
  return new Promise((resolve) => {
    const inp = h('input', { type: 'file', accept, style: 'display:none' });
    inp.addEventListener('change', async () => { const f = inp.files[0]; inp.remove(); resolve(f ? await f.text() : null); });
    document.body.append(inp); inp.click();
  });
}

export function pct(x) { return Math.round(x * 100) + '%'; }
export function bar(frac, cls = '') {
  return h('div', { class: 'bar ' + cls, role: 'progressbar', 'aria-valuenow': Math.round(frac * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('span', { style: `width:${Math.max(0, Math.min(100, frac * 100))}%` }));
}
