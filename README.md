<div align="center">

# Journal Lab

### Learn accounting principles and journal entries — from zero to Ind AS and fund NAV.

**[▶ Open the live app](https://journal-lab-by-pranay.vercel.app)** — free · no login · works offline · installable on your phone · **Built by Pranay**

</div>

Journal Lab is a mobile-first practice app for MBA/PGDM finance students preparing for exams and
placement interviews in audit, financial reporting, fund accounting, US tax and FP&A roles.
You read a short lesson, then **build the journal entry yourself** and get instant correction with the reason.

## What's inside

| | |
|---|---|
| 📚 **6 levels, 36 topics** | L1 Foundations → L2 Everyday transactions (GST, TDS) → L3 Adjusting & closing → L4 Final accounts & principles → L5 Ind AS (shares, bonds at EIR, Ind AS 2/12/21/36/37/115/116, consolidation) → L6 Fund accounting & NAV, audit assertions, month-end close |
| ✍️ **379 practice questions** | Entry builder, MCQ, true/false, impact matrix, calculations, T-accounts, spot the error, case chains |
| 🎲 **No two learners get the same paper** | Amounts, party names and dates are generated from templates per learner |
| 🧭 **Learning flow for every concept** | Simple explanation → technical definition → Indian ₹ example → journal entry with narration → why it matters → interview Q&A (Point → Explanation → Example → Conclusion + cross-questions) → practice |
| ★ **Today's 10** | 6 new + 4 spaced-repetition reviews, ~10 minutes; **Minimum day** = 3 entries; streak with "never miss twice" |
| 🔓 **Levels unlock at 80%** | Accuracy on at least 20 questions of the previous level (or "Unlock all" in Settings) |
| 📈 **Progress** | CURRENT STATUS → TARGET → GAP → NEXT ACTION per level, accuracy by topic, weakest 5 topics |
| ⏱ **Mock test** | 30 questions in 30 minutes, mixed levels, no hints, marked out of 100, full solutions |
| 🎤 **Interview mode** | Type or think your answer, reveal the model answer and cross-questions |
| 📖 **Reference** | Golden rules chart, chart of accounts (128 accounts with synonyms), cheat sheets, glossary, printable one-page summary per level |
| ⚙ **Settings** | Light / dark / sepia / high-contrast themes, Hinglish hints, export/import progress (JSON), import your own question bank |
| ⤓ **Install as an app** | PWA: "Install app" button (Android/desktop) or Share → Add to Home Screen (iPhone). Works offline |

US GAAP differences are noted in one line wherever they matter.

## How it is built

- Plain HTML, CSS and JavaScript modules — **no dependencies**, no framework, nothing to `npm install`.
- All lessons and questions live in **JSON files, one per topic**, in [`content/topics/`](content/topics).
- [`content/accounts.json`](content/accounts.json) is the chart of accounts (with synonyms the entry builder accepts, e.g. "Accounts payable" → Creditors).
- `npm run build` **validates every question first**. The build fails if any entry does not balance (debits ≠ credits),
  uses an account that is not in the chart of accounts, lacks an explanation, has an MCQ answer out of range, or leaves a
  template placeholder unfilled. Randomised questions are checked across 40 generated versions.
- Progress is stored only in the browser (`localStorage`).
- Deployed on Vercel: every push to `main` runs `npm run build` and publishes `dist/`.

```bash
npm run validate   # check all content
npm test           # validate + engine self-test
npm run dev        # build and serve at http://localhost:5173
```

## Adding questions (no code needed)

Open a topic file in `content/topics/` and add an object to `"questions"`:

```json
{
  "id": "l2-gs-99",
  "type": "entry",
  "q": "Bought goods from {supplier} for ₹{A} plus GST @ 18% (same state), on credit.",
  "vars": { "A": [10000, 200000, 1000] },
  "lines": ["dr purchases A", "dr input_cgst A*0.09", "dr input_sgst A*0.09", "cr creditors A*1.18"],
  "narration": "Being goods purchased on credit @ 18% GST.",
  "explain": "Purchases ₹{A}; CGST and SGST ₹{=A*0.09} each; supplier owed ₹{=A*1.18}."
}
```

- `vars`: `[min, max, step]` for a random number, `{ "pick": [..] }` to choose from a list, or a formula using earlier variables.
- In text: `{A}` prints a variable, `{=A*0.09}` prints a formula, and `{customer}`, `{supplier}`, `{owner}`, `{bank}`, `{company}`, `{fund}`, `{date}`, `{month}` print random names and dates.
- Lines: `"dr <account_id> <amount formula>"` or `"cr …"`. Account ids are in `content/accounts.json`.
- Other types: `mcq` (`options`, `answer` index), `numeric` (`answer` formula), `impact` (`lines`; arrows are worked out automatically),
  `taccount` (`account`, `opening`, `postings`), `error` (`wrong` or `set` + `bad`, and the correct `lines`), `case` (`steps`, `ask`).
- Optional: `alts` (other accepted entries), `usgaap` (one-line note), `hint`.

Then run `npm run validate`. If it passes, commit — Vercel rebuilds automatically.

## Import your own question bank

In the app: **Settings → Import question bank**. The importer is lenient so you can bring questions from a spreadsheet export:

```json
{
  "title": "My fund accounting questions",
  "level": 6,
  "accounts": [{ "id": "custody_fee_payable", "name": "Custody Fee Payable A/c", "type": "liability" }],
  "questions": [
    { "question": "Accrue custody fees of ₹12,000.",
      "entry": [{ "account": "Fund Administration Expense", "debit": 12000 }, { "account": "custody_fee_payable", "credit": 12000 }],
      "explanation": "Custody fees are accrued monthly and reduce NAV." },
    { "question": "Dividend income is recognised on…", "options": ["Ex-dividend date", "Record date"], "answer": "A",
      "explanation": "The fund is entitled from the ex-date." },
    { "question": "NAV ₹51 crore, 3 crore units. NAV per unit?", "type": "numeric", "answer": 17, "explanation": "51 ÷ 3 = ₹17." }
  ]
}
```

- Field names `q`/`question`/`prompt`, `explain`/`explanation`/`reason`, `lines`/`entry`/`journal` are all accepted.
- Accounts can be given by id or by name/synonym; unknown names are created automatically (or declare them in `accounts`).
- `answer` may be an index, a letter (`"B"`) or the option text.
- Every question is validated; anything that does not balance or has no explanation is skipped and listed.
- See [`docs/sample-question-bank.json`](docs/sample-question-bank.json).

## Report a mistake

Every lesson and question has a **⚑ Report a mistake** link that opens a pre-filled GitHub issue.
Accuracy matters more than volume — entries follow Indian practice and Ind AS.

## Licence

MIT — built by Pranay.
