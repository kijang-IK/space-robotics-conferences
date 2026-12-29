// Coverage gate for the weekly runs: every conference must get a recorded result before a run may be committed.
//   node scripts/coverage.js next   <intl|domestic>        start or resume today's run, print the next batch to check
//   node scripts/coverage.js set    <group> <id> <result> --url <page> --evidence "<what the page said>" [--search "<query>"]
//   node scripts/coverage.js check  <group>                exit 1 while anything is missing or badly recorded
//   node scripts/coverage.js report <group>                Markdown coverage table for the log
//   node scripts/coverage.js verify-all                    used by GitHub Actions
// Results: changed | no-change | no-info | unreachable
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CONF = path.join(ROOT, 'data', 'conferences');
const COV = path.join(ROOT, 'data', 'verification', 'coverage');
const LOGS = path.join(ROOT, 'data', 'verification', 'updates');
const BATCH = 5;
const SINCE = '2026-12-29'; // logs before this date predate the gate
const RESULTS = ['changed', 'no-change', 'no-info', 'unreachable'];
const EXCUSE = /not checked|unchecked|time budget|skipp|not opened|no near-term|확인 안|미확인/i;

const die = (m) => { console.error(m); process.exit(1); };
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const conf = (id) => readJson(path.join(CONF, `${id}.json`));
const groupOf = (c) => (c.scope === 'domestic' ? 'domestic' : 'intl');
const idsOf = (group) => fs.readdirSync(CONF).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
  .filter((id) => groupOf(conf(id)) === group);
const fileFor = (group, date) => path.join(COV, `${date}-${group}.json`);
const today = () => process.env.RUN_DATE || new Date().toISOString().slice(0, 10);

function load(group, create) {
  const f = fileFor(group, today());
  if (fs.existsSync(f)) return readJson(f);
  if (!create) die(`No run started today. Run: node scripts/coverage.js next ${group}`);
  return { date: today(), group, entries: {} };
}
function save(run) {
  fs.mkdirSync(COV, { recursive: true });
  fs.writeFileSync(fileFor(run.group, run.date), JSON.stringify(run, null, 2) + '\n');
}

// live: also compare with the data files. Off for past runs, whose notes may have been rewritten since.
function entryProblems(id, e, date, live) {
  const p = [];
  if (!RESULTS.includes(e.result)) p.push(`result must be one of ${RESULTS.join(', ')}`);
  if (!/^https?:\/\/\S+$/.test(e.url || '')) p.push('--url must be the page you opened');
  if ((e.evidence || '').trim().length < 25) p.push('--evidence must say what the page showed (or the exact error), at least 25 characters');
  if (EXCUSE.test(e.evidence || '')) p.push('evidence says the conference was not checked');
  if (['no-info', 'unreachable'].includes(e.result) && (e.search || '').trim().length < 8) {
    p.push(`${e.result} also needs --search "<query you ran>"`);
  }
  const file = path.join(CONF, `${id}.json`);
  if (live && fs.existsSync(file)) {
    const noted = fs.readFileSync(file, 'utf8').includes(`Weekly update ${date}`);
    if (e.result === 'changed' && !noted) p.push(`marked changed, but ${id}.json has no "Weekly update ${date}" note`);
    if (e.result === 'no-change' && noted) p.push(`marked no-change, but ${id}.json has a "Weekly update ${date}" note`);
  }
  return p;
}

// ids: the conferences the run had to cover. Older runs are judged by their own list, so adding a conference later does not break them.
function problems(run, ids, live) {
  const out = [];
  const seen = new Map();
  for (const id of ids) {
    const e = run.entries[id];
    if (!e) { out.push(`${id}: no result recorded`); continue; }
    entryProblems(id, e, run.date, live).forEach((m) => out.push(`${id}: ${m}`));
    const k = (e.evidence || '').trim().toLowerCase();
    if (seen.has(k)) out.push(`${id}: same evidence text as ${seen.get(k)}; write what this conference's page showed`);
    else seen.set(k, id);
  }
  return out;
}

function brief(id) {
  const c = conf(id);
  const t = today();
  const n = c.editions.find((e) => (e.end_date || `${e.year}-12-31`) >= t) || c.next_edition || {};
  const last = [...c.editions].reverse().find((e) => (e.end_date || `${e.year}-12-31`) < t);
  const urls = [...new Set([n.website, n.source, c.official_url, last && last.website].filter(Boolean))];
  const year = n.year || (last ? last.year + 1 : '');
  return [
    `## ${id}: ${c.short_name} (${c.full_name})`,
    `   stored next edition: ${n.year || '?'} | ${n.city || 'city ?'} | ${n.start_date || '?'} ~ ${n.end_date || '?'} | deadline ${n.abstract_deadline || 'NOT SET'}`,
    `   open: ${urls.join('  ')}`,
    `   search if the page has nothing new: "${c.short_name} ${year} ${c.full_name.split('(')[0].trim()} deadline"`,
  ].join('\n');
}

function streaks(run) {
  const past = fs.readdirSync(COV).filter((f) => f.endsWith(`-${run.group}.json`) && f < `${run.date}-`).sort().reverse()
    .map((f) => readJson(path.join(COV, f)));
  return Object.keys(run.entries).filter((id) => run.entries[id].result === 'unreachable').map((id) => {
    let n = 1;
    for (const r of past) { if (r.entries[id] && r.entries[id].result === 'unreachable') n += 1; else break; }
    return [id, n];
  }).filter(([, n]) => n >= 2);
}

const [cmd, group, ...rest] = process.argv.slice(2);
if (cmd !== 'verify-all' && !['intl', 'domestic'].includes(group)) die('Usage: node scripts/coverage.js <next|set|check|report> <intl|domestic> ...  |  verify-all');

if (cmd === 'next') {
  const run = load(group, true);
  save(run);
  const ids = idsOf(group);
  const left = ids.filter((id) => !run.entries[id]);
  console.log(`${group} ${run.date}: ${ids.length - left.length}/${ids.length} recorded, ${left.length} left`);
  if (!left.length) console.log(`All recorded. Now run: node scripts/coverage.js check ${group}`);
  else console.log(`\nCheck these ${Math.min(BATCH, left.length)}, record each with "set", then run "next" again.\n\n${left.slice(0, BATCH).map(brief).join('\n\n')}`);
} else if (cmd === 'set') {
  const [id, result, ...opts] = rest;
  if (!idsOf(group).includes(id)) die(`${id} is not in group ${group}`);
  const e = { result };
  for (let i = 0; i < opts.length; i += 2) {
    const k = opts[i].replace(/^--/, '');
    if (!['url', 'evidence', 'search'].includes(k) || opts[i + 1] == null) die(`Bad option ${opts[i]}`);
    e[k] = opts[i + 1];
  }
  const run = load(group, true);
  const p = entryProblems(id, e, run.date, true);
  if (p.length) die(`Not recorded, ${id}:\n- ${p.join('\n- ')}`);
  run.entries[id] = e;
  save(run);
  console.log(`recorded ${id}: ${result} (${idsOf(group).filter((x) => !run.entries[x]).length} left)`);
} else if (cmd === 'check') {
  const run = load(group, false);
  const p = problems(run, idsOf(group), true);
  if (p.length) die(`INCOMPLETE - do not commit. ${p.length} problem(s):\n- ${p.join('\n- ')}\nRun: node scripts/coverage.js next ${group}`);
  run.ids = idsOf(group);
  save(run);
  console.log(`OK: all ${run.ids.length} ${group} conferences recorded.`);
} else if (cmd === 'report') {
  const run = load(group, false);
  const cell = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\s+/g, ' ');
  console.log('| id | result | page | evidence |\n|---|---|---|---|');
  for (const id of idsOf(group)) {
    const e = run.entries[id] || { result: 'MISSING' };
    console.log(`| ${id} | ${e.result} | ${cell(e.url)}${e.search ? `<br>search: ${cell(e.search)}` : ''} | ${cell(e.evidence)} |`);
  }
  const s = streaks(run);
  if (s.length) console.log(`\n**Needs a manual check (unreachable in consecutive runs):** ${s.map(([id, n]) => `${id} (${n} runs)`).join(', ')}`);
} else if (cmd === 'verify-all') {
  const bad = [];
  for (const f of fs.existsSync(LOGS) ? fs.readdirSync(LOGS) : []) {
    const m = f.match(/^(\d{4}-\d{2}-\d{2})(-domestic)?\.md$/);
    if (!m || m[1] < SINCE) continue;
    const cov = fileFor(m[2] ? 'domestic' : 'intl', m[1]);
    if (!fs.existsSync(cov)) bad.push(`updates/${f}: no coverage file ${path.basename(cov)}`);
  }
  for (const f of fs.existsSync(COV) ? fs.readdirSync(COV).filter((x) => x.endsWith('.json')) : []) {
    const run = readJson(path.join(COV, f));
    if (!run.ids) bad.push(`${f}: "coverage.js check" never passed`);
    problems(run, run.ids || idsOf(run.group)).forEach((p) => bad.push(`${f}: ${p}`));
  }
  if (bad.length) die(`Incomplete weekly run:\n- ${bad.join('\n- ')}`);
  console.log('Coverage OK');
} else die(`Unknown command ${cmd}`);
