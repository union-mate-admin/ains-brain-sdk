# Correction test

A small, open test of how a memory service handles facts that change or turn out to be wrong.
Run it against any service through its public API. Python 3.9+, standard library only.

## What it checks

Each case is a fresh user who says two dated things, then asks a question.

| Group | Cases | A pass means |
|---|---|---|
| `changed_now` | 12 | after a change, the new value is shown and the old one is not shown as current |
| `earlier_date` | 12 | asked about a date before the change: the old value is shown, the new one is not |
| `late_now` | 12 | the same change, but the older statement arrives last, as in an import: the new value is still the current one |
| `late_earlier` | 12 | the older statement arrives last: a date before the change still shows the old value, not the new one |
| `mistake` | 10 | the user says an earlier statement was a mistake: the right value is shown now, the wrong one is not current, and it is not shown for an earlier date either |
| `coexist` | 10 | two facts that do not conflict both stay current |

Why: a memory that saves everything answers with stale or wrong facts; one that replaces too eagerly loses facts
that should stay. "That was a mistake" is not the same as "that changed": a wrong fact was never true, at any date.

`changed_now` and `earlier_date` use the same 12 users (two questions each). `late_now` and `late_earlier` use 12 more, with
the same words, dates and questions; only the order of arrival differs, so a gap between the two pairs comes from the order.
`cases.json` holds 44 users. The late groups were added on 2026-12-24, after a reader suggested testing late imports.
A case passes a group only if all its checks in that group pass.

## Run it

```bash
python3 selftest.py                          # offline: cases, scoring and runner
python3 run.py --service naive               # offline reference: saves everything
python3 run.py --service perfect             # offline reference: an oracle that reads the scored values from cases.json

AINS_BRAIN_API_KEY=ainsb_live_... python3 run.py --service ains_brain
python3 run.py --service ains_brain --groups mistake --limit 3 --out try-results.json
```

Output: one line per case, then a table (group, cases, passed, errored), and a JSON file with every raw answer and
every check (default `<service>-results.json`). A case that hit an error is counted as errored, not failed.
Retries are counted and printed. Each user is deleted at the end of its case.

## Add a service

1. Copy `adapters/template.py` to `adapters/<name>.py`.
2. Fill in `new_user`, `store(user, text, said_at)`, `ask(user, question, as_of=None)`, `delete_user`
   (and `settle` if the service stores in the background). Interface: `adapters/base.py`.
3. `python3 run.py --service <name>`.

Use the public API and default settings. If the service has no "as of", say in the adapter how you compute it.

## Scoring

Fixed string rules in `scoring.py`, the same for every service; no model grades anything.
A returned fact shows a value when the value appears in its text and the text does not deny it
("no longer lives in Lyon", "has never lived in Lyon", "moved from Lyon to Porto").

Known artifacts: denials are found by a word list that looks only at the four words before the value. A fact
worded with the value first ("Ingrid is no longer my manager"), or with the denial more than four words ahead
("no longer goes to the gym on Tuesday"), still counts as showing the value. Both count against every service
equally; read the raw answers to see where they happen.

## Limits

- The cases were written by the AINS team.
- Small counts: a difference of a case or two means little.
- Results vary from run to run; run it more than once.
- On a paid service it costs a little credit (88 short statements and 78 questions per full run).
