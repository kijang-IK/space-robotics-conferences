# Weekly update procedure

Instructions for the two automated weekly runs. The goal is to keep `data/conferences/*.json` current:
newly announced editions, dates, venues, deadlines, deadline extensions and changed official URLs.
Every change must be backed by a source.

| Run | Group | When | Conferences |
|---|---|---|---|
| International | `intl` | Monday 05:00 KST | every file without `"scope": "domestic"` |
| Korean domestic | `domestic` | Monday 06:00 KST | files with `"scope": "domestic"` (KSAS, KROS, SASE, ICROS) |

Work only on your own group. **There is no time or turn budget.** A run is finished when
`node scripts/coverage.js check <group>` prints OK, not when the urgent conferences are done.

## 1. Check every conference, five at a time

```bash
node scripts/coverage.js next <group>     # prints the next 5 conferences: stored values, pages to open, a search query
# open the pages, edit the JSON if something changed, then record each one:
node scripts/coverage.js set <group> <id> <result> --url "<page you opened>" --evidence "<what it said>" [--search "<query>"]
node scripts/coverage.js next <group>     # repeat until it says "All recorded"
```

| result | when | also required |
|---|---|---|
| `changed` | you edited the JSON | a `Weekly update YYYY-MM-DD` note in that file |
| `no-change` | the page confirms the stored values | |
| `no-info` | the page shows only a past edition, or no deadline | `--search` with the query you ran |
| `unreachable` | error, timeout or bot check, after trying a second page | `--search` with the query you ran |

If the first `next` of a run already says "All recorded", someone completed today's check before you. Do the full check anyway
under the next date: put `RUN_DATE=<tomorrow, YYYY-MM-DD>` before every `coverage.js` command and use that date in notes and log names.

`--evidence` is a short statement of what the page showed (dates, deadline, or the exact error). Record only pages you
actually opened and searches you actually ran in this run. Do not copy last week's evidence.

For each conference check:

- the next edition (`next_edition` and any edition whose `end_date` is today or later),
- editions whose `abstract_deadline` is null or whose dates are null,
- whether a new edition / host city / call for papers has been announced,
- whether an announced deadline was **extended** (IAC, ICRA, IROS, EUCASS, APISAT and others
  often extend by 1–3 weeks — the final extended date is the one we store),
- whether `official_url` or the edition `source` URL now redirects or 404s and has a new home.

**A stored URL that still shows last year's edition proves nothing.** Series often move to a new site each time
(on 2026-12-29, IAA SSEO, ICSSA and UR 2027 were all announced on new sites while the stored pages were unchanged).
So for `no-info`, search for the next edition by name and year, and try the obvious new address
(`https://<year>.<domain>`). If a page returns 200 but looks empty, look for an `<iframe src>` in its HTML and open that.
Aggregator hits are leads: follow them to the official page before storing anything.

### Korean domestic conferences (`"scope": "domestic"`)

- Watch the notice boards as well as the conference lists: KSAS announces the next year's dates in December at
  `https://ksas.or.kr/Board/Board.asp?B_CATE=BBS2&PAGENUM2=2` (행사안내), months before the conference list changes. SASE has
  `https://sase.or.kr/about/about07.asp` (당해년도 사업일정). Notices are often images: download the image with curl and Read it.
- One society page can settle several conferences (KSAS spring/space/fall, SASE spring/fall), but write separate evidence for each.
- Sources are the society sites, not web search (domestic deadlines are rarely indexed):
  KSAS `https://ksas.or.kr/Conference/ConferenceList.asp?AC=0`, KROS `https://kros.org/Conference/ConferenceList.asp?AC=0`,
  SASE `https://www.sase.or.kr/`, ICROS `http://www.icros.org/`, plus each file's `official_url` / edition `source`.
- These pages are EUC-KR. If WebFetch returns garbled text, use
  `curl -s -L <url> | node -e "let b=[];process.stdin.on('data',d=>b.push(d)).on('end',()=>console.log(new TextDecoder('euc-kr').decode(Buffer.concat(b)).replace(/<[^>]+>/g,' ')))"`.
- **Rate limit:** kros.org, sase.or.kr, icros.org and ksas.or.kr blocked our IP after 25–35 quick requests. Open at most
  ~5 pages per society per run, one at a time, at least 10 seconds apart (`sleep 10`). Start from the society's current
  conference list; only open an edition page when the list shows something new.
- If a society refuses connections, record `unreachable`, and do not try to get around the block (no proxies, no mirrors).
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

## 3. Check, rebuild, log, publish

```bash
node scripts/coverage.js check <group>    # must print OK; if it prints INCOMPLETE, go back to section 1
node scripts/build.js
node scripts/coverage.js report <group>   # Markdown coverage table for the log
```

Write the log: `data/verification/updates/YYYY-MM-DD.md` for `intl`, `data/verification/updates/YYYY-MM-DD-domestic.md` for
`domestic` (use the date in the coverage file name). It holds a table of every change (conference, year, field, old, new, source), the
output of `report`, and anything you could not confirm. If nothing changed, still write the file and say so.

Then commit and push to `main`, only through the check:

```bash
node scripts/coverage.js check <group> && git add -A && git commit -m "Weekly update YYYY-MM-DD: <n> changes" && git push origin main
```

(For the domestic run: `Weekly update YYYY-MM-DD (domestic): <n> changes`.) The GitHub Action `weekly-coverage` runs
`coverage.js verify-all` on every push and fails if a log has no complete coverage file.

GitHub Pages redeploys `docs/index.html` automatically after the push.
