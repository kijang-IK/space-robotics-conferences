# Weekly update procedure

Instructions for the automated weekly run (every Monday 05:00 KST). The goal is to keep
`data/conferences/*.json` current: newly announced editions, dates, venues, deadlines,
deadline extensions and changed official URLs. Every change must be backed by a source.

## 1. Find what can have changed

```bash
node scripts/build.js            # refresh README/CSV with today's date first
cat data/upcoming.csv
```

Check, for **every** conference in `data/conferences/`:

- the next edition (`next_edition` and any edition whose `end_date` is today or later),
- editions whose `abstract_deadline` is null or whose dates are null,
- whether a new edition / host city / call for papers has been announced,
- whether an announced deadline was **extended** (IAC, ICRA, IROS, EUCASS, APISAT and others
  often extend by 1–3 weeks — the final extended date is the one we store),
- whether `official_url` or the edition `source` URL now redirects or 404s and has a new home.

Prioritise conferences whose deadline is within the next 60 days or still unannounced — but
**do not stop after the priority ones.** Every file in `data/conferences/` must appear in the log's
coverage table (section 3) with one of: `changed`, `checked, no change`, `no new info on site`, or
`could not open (<reason>)`. A run that leaves conferences out is incomplete. If a site fails,
try its other pages (key dates, call for papers) and a web search before marking it.

### Korean domestic conferences (`"scope": "domestic"`)

- Sources are the society sites, not web search (domestic deadlines are rarely indexed):
  KSAS `https://ksas.or.kr/Conference/ConferenceList.asp?AC=0`, KROS `https://kros.org/Conference/ConferenceList.asp?AC=0`,
  SASE `https://www.sase.or.kr/`, ICROS `http://www.icros.org/`, plus each file's `official_url` / edition `source`.
- These pages are EUC-KR. If WebFetch returns garbled text, use
  `curl -s -L <url> | node -e "let b=[];process.stdin.on('data',d=>b.push(d)).on('end',()=>console.log(new TextDecoder('euc-kr').decode(Buffer.concat(b)).replace(/<[^>]+>/g,' ')))"`.
- **Rate limit:** kros.org, sase.or.kr, icros.org and ksas.or.kr blocked our IP after 25–35 quick requests. Open at most
  ~5 pages per society per run, one at a time, at least 10 seconds apart (`sleep 10`). Start from the society's current
  conference list; only open an edition page when the list shows something new.
- Deadlines are KST and are extended often. Store the final date in `abstract_deadline`; when you
  change it because of an extension, keep the first announced date in `original_deadline`.

## 2. Rules for editing data

- Only change a value when you have opened a **primary source** yourself: the official
  conference site, the call-for-papers PDF, the organiser's news page (IEEE RAS, IAF, AIAA,
  IAA, ESA, …) or an archived copy of one of those. Aggregators (WikiCFP, conference-index
  sites) may be used only when nothing else exists, and the note must say `(aggregator-only)`.
- `abstract_deadline` = the main regular abstract/paper submission deadline, including official
  extensions. Exclude late-breaking, poster-only, workshop and grace-period dates.
- `website` (per edition) = that edition's own homepage (e.g. `https://2027.ieee-iros.org/`).
  The site links each conference to the nearest upcoming edition's `website` once it exists, otherwise
  to the latest past edition's `website`, otherwise `official_url`. So whenever a new edition site goes
  live (even a "coming soon" page with real dates), add that edition (or its `website`) right away.
  Do not use a placeholder page with no conference content.
- Optional extra deadlines, shown as separate entries on the site: `abstract_registration_deadline`
  (abstract/intent registration before the main deadline) and `student_paper_deadline` (a separate
  student-session/competition paper deadline, e.g. ISTS). Add them only from a primary source.
- Dates are `YYYY-MM-DD`. Keep the existing schema, 2-space indentation and a trailing newline.
  Keep `editions` sorted by year. New editions use the same fields as existing ones
  (`year, city, region, country, venue, start_date, end_date, abstract_deadline, source,
  continent, notes`); `continent` is one of Europe, Asia, North America, South America,
  Oceania, Africa.
- For every changed edition, set `source` to the URL that proves the new value and append to
  `notes`: `Weekly update YYYY-MM-DD: <old → new and why>`.
- Never delete editions or sources. Never invent values; leave `null` when unconfirmed.
- Do not edit `data/keywords/` unless a new conference is added (then follow the schema of an
  existing keyword file and `data/keywords/taxonomy.json`).
- Validate every edited file: `node -e "JSON.parse(require('fs').readFileSync('<file>','utf8'))"`.

## 3. Rebuild, log, publish

```bash
node scripts/build.js
```

Write `data/verification/updates/YYYY-MM-DD.md` (the run date) listing every change as a table
(conference, year, field, old, new, source), then a **coverage table with one row per conference file**
(id, result, URL opened), and anything you could not confirm. If nothing changed, still write the file and say so.

Then commit and push to `main`:

```bash
git add -A
git commit -m "Weekly update YYYY-MM-DD: <n> changes"
git push origin main
```

GitHub Pages redeploys `docs/index.html` automatically after the push.
