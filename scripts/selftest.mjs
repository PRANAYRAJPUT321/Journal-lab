// Quick checks that the engine grades correctly and the validator catches bad content.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadContent } from './load-content.mjs';
import { indexContent, instantiate, gradeEntry, impactOf, validateQuestion, evalExpr, tBalance } from '../src/js/engine.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const C = indexContent(loadContent(root));
const coa = C.coa;

assert.equal(evalExpr('round(1000*0.18/2)+3*(2-1)', {}), 93);
const q = { id: 't1', type: 'entry', q: 'Rent ₹{A}', vars: { A: [1000, 2000, 100] }, lines: ['dr rent A', 'cr cash A'], explain: 'Rent is an expense.' };
const inst = instantiate(q, 42);
assert.equal(inst.lines[0].amt, inst.lines[1].amt);
assert.ok(gradeEntry([{ side: 'dr', acc: 'rent', amt: inst.vars.A }, { side: 'cr', acc: 'cash', amt: inst.vars.A }], inst, coa).correct);
assert.ok(!gradeEntry([{ side: 'cr', acc: 'rent', amt: inst.vars.A }, { side: 'dr', acc: 'cash', amt: inst.vars.A }], inst, coa).correct);
// equivalent accounts (Interest Receivable = Accrued Income) are accepted
const q2 = { id: 't2', type: 'entry', q: 'Accrued interest', lines: ['dr accrued_income 500', 'cr interest_income 500'], explain: 'Income earned not received.' };
assert.ok(gradeEntry([{ side: 'dr', acc: 'interest_receivable', amt: 500 }, { side: 'cr', acc: 'interest_income', amt: 500 }], instantiate(q2), coa).correct);
// validator catches an unbalanced entry, unknown account and missing explanation
assert.ok(validateQuestion({ ...q, lines: ['dr rent A', 'cr cash A+1'] }, coa, 'x').some((e) => e.includes('≠')));
assert.ok(validateQuestion({ ...q, lines: ['dr rentt A', 'cr cash A'] }, coa, 'x').some((e) => e.includes('not in the chart')));
assert.ok(validateQuestion({ ...q, explain: '' }, coa, 'x').some((e) => e.includes('explanation')));
// impact matrix and T-account maths
assert.deepEqual(impactOf([{ side: 'dr', acc: 'cash', amt: 10 }, { side: 'cr', acc: 'capital', amt: 10 }], coa), { asset: 'up', liability: 'none', capital: 'up', income: 'none', expense: 'none' });
assert.deepEqual(tBalance({ side: 'dr', amt: 100 }, [{ side: 'cr', amt: 150 }]), { amt: 50, side: 'cr', dr: 100, cr: 150 });
// every built-in question instantiates for many learners without throwing
let n = 0;
for (const { q: qq } of Object.values(C.questions)) for (let s = 1; s <= 5; s++) { instantiate(qq, s * 101); n++; }
console.log(`✓ Self-test passed (${n} instances generated)`);
