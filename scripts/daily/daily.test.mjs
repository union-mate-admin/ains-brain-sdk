// Offline tests for the daily article pipeline: node --test scripts/daily/ (no network, no key; a fake writer).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync, cpSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";

import { LANGS, MATRIX, pageUrl, addDays } from "./config.mjs";
import { loadBundle } from "./bundle.mjs";
import { checkItem, checkSocial } from "./check.mjs";
import { fakeWriter, geminiWriter, CostMeter, CostCapError } from "./writer.mjs";
import { writeDay, pickTopic, needsBackTranslation, requestFor } from "./write.mjs";
import { publishDay, pastePack, capAllows, markIntents } from "./publish.mjs";
import { languageClaimsIn } from "./rules.mjs";
import { loadItems, signature, nearDuplicate } from "./record.mjs";
import { languageCheck } from "./language-check.mjs";
import { CHANNELS } from "./channels/index.mjs";
import { parseArticle, setField } from "../content-queue.mjs";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const bundle = loadBundle(REPO);
const topics = JSON.parse(readFileSync(join(REPO, "content", "topics.json"), "utf8")).topics;
const START = "2027-01-04";

/** A content dir in a temp folder: daily/ and language_state.json (every language at `state`, English passed). */
function contentDir(states = {}) {
  const dir = mkdtempSync(join(tmpdir(), "daily-"));
  mkdirSync(join(dir, "daily"), { recursive: true });
  const languages = Object.fromEntries(LANGS.map((l) => [l, { state: states[l] ?? (l === "en" ? "passed" : "pending") }]));
  writeFileSync(join(dir, "language_state.json"), JSON.stringify({ languages }, null, 2));
  return dir;
}
const allPassed = () => Object.fromEntries(LANGS.map((l) => [l, "passed"]));
const meter = () => new CostMeter({ capUsd: 0.5, inPerM: 1.5, outPerM: 7.5 });

async function writeDays(dir, n, opts = {}) {
  for (let i = 0; i < n; i++) {
    await writeDay({ contentDir: dir, date: addDays(START, i), writer: opts.writer ?? fakeWriter(), bundle, topics, meter: meter(), log: () => {} });
  }
}
const item = (dir, date, lang) => loadItems(join(dir, "daily")).find((x) => x.date === date && x.lang === lang);
/** Every file under dir with its hash: to prove a run changed nothing. */
function snapshot(dir) {
  const out = {};
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else out[p] = createHash("sha256").update(readFileSync(p)).digest("hex"); } };
  walk(dir);
  return out;
}
const noNetwork = () => { const calls = []; const fetch = async (url) => { calls.push(String(url)); throw new Error(`network call in a test: ${url}`); }; return { fetch, calls }; };

// ---------------------------------------------------------------- bundle and topics

test("facts bundle: the site's facts, stories, evidence, prices and the API spec are present", () => {
  for (const f of ["features.json", "use_cases.json", "use_cases.evidence.json", "use_case_pages.json", "prices.json", "cost_examples.json", "openapi.v1.json", "derived.json", "manifest.json"])
    assert.ok(existsSync(join(REPO, "content", "facts", f)), f);
  assert.ok(bundle.endpoints.some((e) => e.path === "/v1/recall" && e.method === "POST"));
  assert.ok(bundle.fields.has("occurred_at") && bundle.fields.has("source_text"));
  assert.ok(bundle.sdk.methods.has("retain") && bundle.sdk.methods.has("waitForRequest"));
  assert.ok(!bundle.sdk.methods.has("send"), "private methods are not SDK calls");
  assert.ok(bundle.numberOk("250") && bundle.numberOk("1,950") && !bundle.numberOk("999.37"));
});

test("topic bank: at least 90 topics, each with a use case, an angle, SDK calls that exist and facts that resolve", () => {
  assert.ok(topics.length >= 90, `${topics.length} topics`);
  assert.equal(new Set(topics.map((t) => t.id)).size, topics.length, "ids are unique");
  for (const t of topics) {
    assert.ok(t.use_case && t.angle, t.id);
    assert.ok(t.calls.length && t.calls.every((c) => bundle.sdk.methods.has(c)), `${t.id}: calls ${t.calls}`);
    assert.ok(t.facts.length && t.facts.every((r) => bundle.resolve(r) !== undefined), `${t.id}: facts ${t.facts}`);
  }
});

test("topic pick: no topic repeats within 60 days", () => {
  const used = [];
  for (let i = 0; i < 400; i++) {
    const date = addDays(START, i);
    const t = pickTopic(topics, used, date);
    const last = used.filter((u) => u.topic === t.id).at(-1);
    if (last) assert.ok(addDays(last.date, 60) <= date, `${t.id} on ${last.date} and ${date}`);
    used.push({ topic: t.id, date });
  }
});

// ---------------------------------------------------------------- writer, cost cap

test("fake writer: a day is 8 files whose checks pass (all languages passed), with front matter", async () => {
  const dir = contentDir(allPassed());
  await writeDays(dir, 1);
  const files = readdirSync(join(dir, "daily", START)).sort();
  for (const l of LANGS) assert.ok(files.includes(`${l}.md`), l);
  const en = item(dir, START, "en");
  for (const k of ["title", "description", "slug", "lang", "topic", "index", "checks", "published"]) assert.ok(k in en.meta, k);
  for (const l of LANGS) {
    const it = item(dir, START, l);
    assert.equal(it.meta.checks.pass, true, `${l}: ${JSON.stringify(it.meta.checks.reasons)}`);
    assert.equal(it.meta.slug, en.meta.slug);
  }
  assert.equal(en.meta.index, true);
  assert.equal(item(dir, START, "ja").meta.index, false, "a translation is noindex until 10 pass back-translation");
  const cost = JSON.parse(readFileSync(join(dir, "daily", START, "cost.json"), "utf8"));
  assert.ok(cost.spent_usd > 0 && cost.spent_usd <= 0.5);
  assert.ok(!JSON.stringify(cost).includes("gemini"), "no writer name in the record");
});

test("a second run the same day writes nothing new and spends nothing", async () => {
  const dir = contentDir(allPassed());
  await writeDays(dir, 1);
  const before = snapshot(dir);
  const w = fakeWriter();
  await writeDay({ contentDir: dir, date: START, writer: w, bundle, topics, meter: meter(), log: () => {} });
  assert.equal(w.calls.length, 0);
  assert.deepEqual(snapshot(dir), before);
});

test("cost cap: the run stops before a call that could pass US$0.50 for the day, and says why", async () => {
  const dir = contentDir(allPassed());
  // each fake call reports 30k output tokens = US$0.225 at 7.50/M
  const w = fakeWriter({ usage: { promptTokenCount: 1000, candidatesTokenCount: 30000 } });
  const logs = [];
  const r = await writeDay({ contentDir: dir, date: START, writer: w, bundle, topics, meter: new CostMeter({ capUsd: 0.5, inPerM: 1.5, outPerM: 7.5 }), log: (s) => logs.push(s) });
  const cost = JSON.parse(readFileSync(join(dir, "daily", START, "cost.json"), "utf8"));
  assert.ok(cost.spent_usd <= 0.5, `spent ${cost.spent_usd}`);
  assert.ok(r.skipped.some((s) => /cost cap/.test(s.reason)), JSON.stringify(r.skipped));
  assert.ok(logs.some((s) => /cost cap/.test(s)));
  // a rerun the same day starts from what was spent and cannot pass the cap either
  const w2 = fakeWriter({ usage: { promptTokenCount: 1000, candidatesTokenCount: 30000 } });
  await writeDay({ contentDir: dir, date: START, writer: w2, bundle, topics, meter: new CostMeter({ capUsd: 0.5, inPerM: 1.5, outPerM: 7.5 }), log: () => {} });
  assert.ok(JSON.parse(readFileSync(join(dir, "daily", START, "cost.json"), "utf8")).spent_usd <= 0.5);
});

test("cost meter: thinking tokens count as output; reserve refuses the worst case past the cap", () => {
  const m = new CostMeter({ capUsd: 0.5, inPerM: 1.0, outPerM: 10.0 });
  m.add({ promptTokenCount: 100000, candidatesTokenCount: 10000, thoughtsTokenCount: 20000 });
  assert.equal(Number(m.spentUsd.toFixed(4)), 0.4);
  assert.throws(() => m.reserve("x".repeat(1000), 20000), CostCapError);
  m.reserve("x".repeat(1000), 1000);
});

test("the writing service call: model from env, key in a header (never the URL), output cap set, usage returned; errors hide the key", async () => {
  const seen = [];
  const fetch = async (url, init) => {
    seen.push({ url: String(url), init });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "hello" }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, thoughtsTokenCount: 2 } }), { status: 200 });
  };
  const w = geminiWriter({ apiKey: "k-123", model: "some-writer-id", fetch });
  const r = await w.generate({ system: "s", user: "u", maxOutputTokens: 777 });
  assert.equal(r.text, "hello");
  assert.equal(r.usage.thoughtsTokenCount, 2);
  assert.equal(seen[0].url, "https://generativelanguage.googleapis.com/v1beta/models/some-writer-id:generateContent");
  assert.equal(seen[0].init.headers["x-goog-api-key"], "k-123");
  assert.equal(JSON.parse(seen[0].init.body).generationConfig.maxOutputTokens, 777);
  // reasoning per task: translations and checks at the lowest level, the source article low; the env value wins
  await w.generate({ system: "s", user: "u", maxOutputTokens: 9, thinkingLevel: "minimal" });
  assert.equal(JSON.parse(seen[1].init.body).generationConfig.thinkingConfig.thinkingLevel, "minimal");
  const fixed = geminiWriter({ apiKey: "k", model: "m", fetch, thinkingLevel: "high" });
  await fixed.generate({ system: "s", user: "u", maxOutputTokens: 9, thinkingLevel: "minimal" });
  assert.equal(JSON.parse(seen[2].init.body).generationConfig.thinkingConfig.thinkingLevel, "high");
  for (const [task, level] of [["translate", "low"], ["back", "low"], ["score", "low"], ["social", "low"]]) {
    assert.equal(requestFor(task, { lang: "ja", source: { title: "t", description: "d", body: "b" }, text: "x", back: "y", channels: ["bluesky"], title: "t", body: "b" }).thinkingLevel, level, task);
  }
  const bad = geminiWriter({ apiKey: "k-123", model: "m", fetch: async () => new Response('{"error":"bad key k-123"}', { status: 400 }) });
  await assert.rejects(bad.generate({ system: "s", user: "u", maxOutputTokens: 10 }), (e) => /400/.test(e.message) && !e.message.includes("k-123"));
  // a request refused before any writing (4xx) is not billed; a server error or a lost connection still counts its worst case
  await assert.rejects(bad.generate({ system: "s", user: "u", maxOutputTokens: 10 }), (e) => e.notCharged === true);
  const down = geminiWriter({ apiKey: "k", model: "m", fetch: async () => new Response("{}", { status: 503 }) });
  await assert.rejects(down.generate({ system: "s", user: "u", maxOutputTokens: 10 }), (e) => !e.notCharged);
  const busy = geminiWriter({ apiKey: "k", model: "m", fetch: async () => new Response("{}", { status: 429 }) });
  await assert.rejects(busy.generate({ system: "s", user: "u", maxOutputTokens: 10 }), (e) => !e.notCharged);
  const m = new CostMeter({ capUsd: 1, inPerM: 1, outPerM: 1 });
  m.rejected(); assert.equal(m.spentUsd, 0); assert.equal(m.calls, 1);
  const cut = geminiWriter({ apiKey: "k", model: "m", fetch: async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "{" }] }, finishReason: "MAX_TOKENS" }], usageMetadata: {} }), { status: 200 }) });
  await assert.rejects(cut.generate({ system: "s", user: "u", maxOutputTokens: 10 }), /MAX_TOKENS/);
});

// ---------------------------------------------------------------- checks

async function goodDay(states = allPassed()) {
  const dir = contentDir(states);
  await writeDays(dir, 1);
  return { dir, en: item(dir, START, "en"), ja: item(dir, START, "ja"), state: JSON.parse(readFileSync(join(dir, "language_state.json"), "utf8")) };
}
const ctx = (state, source) => ({ bundle, languageState: state, source });
const withProse = (it, extra) => ({ ...it, body: it.body.replace(/\n## /, `\n${extra}\n\n## `) });

test("checks: every banned word, in all eight languages, blocks the item", async () => {
  const { en, state } = await goodDay();
  assert.equal(checkItem(en, ctx(state)).pass, true);
  const words = [
    "model", "prompt", "モデル", "プロンプト", "模型", "提示词", "提示", "모델", "프롬프트", "modelo", "Modell", "Prompt", "modèle", "invite",
    "benchmark", "ベンチマーク", "벤치마크", "engine", "エンジン", "引擎", "엔진", "moteur", "LLM", "Gemini", "OpenAI", "Google", "グーグル", "谷歌", "구글",
    "the best", "fastest", "world-class", "最高", "最強", "最好", "最佳", "최고", "최강", "el mejor", "o melhor", "der beste", "am besten", "le meilleur", "révolutionnaire",
  ];
  for (const w of words) {
    const r = checkItem(withProse(en, `This line has ${w} in it.`), ctx(state));
    assert.equal(r.results.banned, "fail", `not caught: ${w}`);
    assert.equal(r.pass, false);
  }
});

test("checks: an unknown number, price, endpoint or field name blocks the item", async () => {
  const { en, state } = await goodDay();
  for (const s of ["It costs US$999.37 per call.", "Recall answers in 17 ms.", "Call POST /v1/telepathy to begin.", "Read the `memory_score` field."]) {
    const r = checkItem(withProse(en, s), ctx(state));
    assert.equal(r.results.facts, "fail", s);
  }
  // numbers from the bundle pass, in other writing styles too
  for (const s of ["Retain is US$250.00 per million units.", "Rent went up to 1.950 a month.", "GET /v1/users/{user_id}/history lists it."])
    assert.equal(checkItem(withProse(en, s), ctx(state)).results.facts, "pass", s);
});

test("checks: code may use only SDK calls that exist in this repo's SDK source", async () => {
  const { en, state } = await goodDay();
  assert.match(en.body, /brain\.recall\(/);
  const cases = {
    "unknown method": en.body.replace("brain.recall(", "brain.recallAll("),
    "other package": en.body.replace('from "ains-brain"', 'from "some-memory-lib"'),
    "unknown export": en.body.replace("import { AinsBrain", "import { Brain, AinsBrain"),
    "wrong field": en.body.replace("brain.recall({ ", "brain.recall({ priority: 1, "),
    "object where the SDK takes an id": en.body.replace(/```ts\n/, "```ts\nawait brain.deleteUser({ user_id: \"u\" });\n"),
    "python": en.body.replace("```ts", "```python"),
  };
  for (const [why, body] of Object.entries(cases)) assert.equal(checkItem({ ...en, body }, ctx(state)).results.code, "fail", why);
});

test("checks: no claim that other languages work, in any of the eight languages", async () => {
  const { en, ja, state } = await goodDay();
  for (const s of ["It works in Japanese too.", "Memory is multilingual.", "Store notes in any language.", "Supports other languages."])
    assert.equal(checkItem(withProse(en, s), ctx(state)).results.language_claims, "fail", s);
  for (const s of ["日本語でも使えます。", "多言語に対応。", "支持多语言。", "한국어도 됩니다.", "Funciona en español.", "Auch auf Deutsch.", "Fonctionne en français."])
    assert.equal(checkItem(withProse(ja, s), ctx(state, en)).results.language_claims, "fail", s);
  assert.equal(checkItem(withProse(en, "It is a TypeScript programming language client."), ctx(state)).results.language_claims, "pass");
});

test("checks: links only to our domains; length; translations keep headings and code", async () => {
  const { en, ja, state } = await goodDay();
  assert.equal(checkItem(withProse(en, "See https://example.com/x."), ctx(state)).results.links, "fail");
  assert.equal(checkItem(withProse(en, "See https://dev-brain.ai-no-te.io/docs."), ctx(state)).results.links, "pass");
  const short = { ...en, body: en.body.split("\n## ")[0] + "\n\n```ts\nconst x = 1;\n```\n" };
  assert.equal(checkItem(short, ctx(state)).results.length, "fail");
  assert.equal(checkItem(ja, ctx(state, en)).results.structure, "pass");
  assert.equal(checkItem({ ...ja, body: ja.body.replace(/\n## [^\n]*\n/, "\n") }, ctx(state, en)).results.structure, "fail", "a heading dropped");
  assert.equal(checkItem({ ...ja, body: ja.body.replace("brain.recall(", "brain.retain(") }, ctx(state, en)).results.structure, "fail", "code changed");
  const commented = ja.body.replace(/```ts\n/, "```ts\n// 翻訳されたコメント\n");
  assert.equal(checkItem({ ...ja, body: commented }, ctx(state, en)).results.structure, "pass", "a translated comment line is fine");
});

test("language gate: an item in a pending language is never published", async () => {
  const { dir, en, ja, state } = await goodDay({ ja: "pending" });
  assert.equal(checkItem(en, ctx(state)).results.gate, "pass");
  const r = checkItem(ja, ctx(state, en));
  assert.equal(r.results.gate, "fail");
  assert.equal(r.pass, false);
  assert.equal(ja.meta.publish, false);
  // even a hand-edited front matter cannot publish it: publish re-runs every check
  const file = join(dir, "daily", START, "ja.md");
  writeFileSync(file, setField(readFileSync(file, "utf8"), "publish", true));
  const posted = [];
  const fake = { id: "qiita", kind: "article", enabled: () => true, find: async () => null, post: async (c) => { posted.push(c.lang); return { url: "https://qiita.test/1" }; } };
  const r2 = await publishDay({ contentDir: dir, date: START, env: {}, bundle, channels: [fake], fetch: noNetwork().fetch, log: () => {} });
  assert.equal(posted.length, 0);
  assert.ok(r2.skipped.some((s) => s.channel === "qiita" && /gate/.test(s.reason)), JSON.stringify(r2.skipped));
});

// ---------------------------------------------------------------- back-translation and indexing

test("back-translation: the first 10 per language, then 1 in 7; a failure starts the count again", () => {
  const h = (results) => results.map((r) => ({ back_translation: r === null ? { checked: false } : { checked: true, pass: r } }));
  assert.equal(needsBackTranslation(h([])), true);
  assert.equal(needsBackTranslation(h(Array(9).fill(true))), true);
  const after10 = Array(10).fill(true);
  const picks = [];
  let hist = [...after10];
  for (let i = 0; i < 21; i++) { const need = needsBackTranslation(h(hist)); picks.push(need); hist.push(need ? true : null); }
  assert.equal(picks.filter(Boolean).length, 3, JSON.stringify(picks));
  assert.equal(needsBackTranslation(h([...after10, false])), true);
});

test("index: false for a translation until 10 items in that language pass back-translation, and every check result is stored", async () => {
  const dir = contentDir(allPassed());
  await writeDays(dir, 9);
  for (const it of loadItems(join(dir, "daily")).filter((x) => x.lang === "de")) {
    assert.equal(it.meta.index, false);
    assert.equal(it.meta.back_translation.checked, true);
    assert.equal(it.meta.back_translation.pass, true);
  }
  await writeDays(dir, 10);
  assert.ok(loadItems(join(dir, "daily")).filter((x) => x.lang === "de").every((x) => x.meta.index === true));
  // a failed back-translation blocks that item and sets the language back to noindex
  const bad = fakeWriter({ backScore: 0.2 });
  await writeDay({ contentDir: dir, date: addDays(START, 10), writer: bad, bundle, topics, meter: meter(), log: () => {} });
  const de = item(dir, addDays(START, 10), "de");
  assert.equal(de.meta.back_translation.pass, false);
  assert.equal(de.meta.publish, false);
  assert.ok(loadItems(join(dir, "daily")).filter((x) => x.lang === "de").every((x) => x.meta.index === false));
});

// ---------------------------------------------------------------- social posts and near-duplicates

test("near-duplicate guard: a similar post is refused, a different one is not", () => {
  const a = "Your support agent can recall where an order should ship today, and where it shipped in May.";
  const record = [{ key: "x:en", date: START, sig: signature(a) }];
  assert.equal(nearDuplicate(signature(a + " Try it."), record), true);
  assert.equal(nearDuplicate(signature(a.replace("support agent", "help desk bot")), record), true);
  assert.equal(nearDuplicate(signature("Delete one end user and keep the receipt: one call, never charged."), record), false);
  const r = checkSocial({ channel: "x", lang: "en", text: a + " Try it now." }, { bundle, record, languageState: { languages: { en: { state: "passed" } } } });
  assert.equal(r.pass, false);
  assert.ok(r.reasons.some((x) => /near-duplicate/.test(x)));
});

test("social posts: fresh per channel and language, link to the own-site page, refused when a writer repeats itself", async () => {
  const dir = contentDir(allPassed());
  await writeDays(dir, 1);
  const social = JSON.parse(readFileSync(join(dir, "daily", START, "social.json"), "utf8"));
  const en = item(dir, START, "en");
  const keys = Object.keys(social);
  for (const [ch, caps] of Object.entries(MATRIX)) if (["bluesky", "mastodon", "x", "threads", "linkedin"].includes(ch)) for (const l of Object.keys(caps)) assert.ok(keys.includes(`${ch}:${l}`), `${ch}:${l}`);
  for (const [k, p] of Object.entries(social)) {
    assert.equal(p.ok, true, `${k}: ${p.reasons}`);
    assert.ok(p.text.includes(pageUrl(k.split(":")[1], en.meta.slug)), k);
  }
  assert.equal(new Set(Object.values(social).map((p) => p.text)).size, keys.length, "never identical");
  // a writer that says the same thing every day: the next day's posts are refused as near-duplicates
  const parrot = fakeWriter({ socialText: () => "Recall the current fact and the one before it, with the sentence each came from, in one call." });
  const dir2 = contentDir(allPassed());
  await writeDay({ contentDir: dir2, date: START, writer: parrot, bundle, topics, meter: meter(), log: () => {} });
  const s2 = JSON.parse(readFileSync(join(dir2, "daily", START, "social.json"), "utf8"));
  const oks = Object.values(s2).filter((p) => p.ok);
  assert.ok(oks.length <= Object.keys(MATRIX).length, "at most one accepted per channel before the rest look alike");
  assert.ok(Object.values(s2).some((p) => !p.ok && p.reasons.some((x) => /near-duplicate/.test(x))));
});

// ---------------------------------------------------------------- publishing: caps, idempotency, dry run

const fakeChannel = (id, kind, posted) => ({
  id, kind, enabled: () => true, find: async () => null,
  post: async (c) => { posted.push({ id, lang: c.lang, date: c.item.date }); return { url: `https://${id}.test/${c.lang}/${c.item.date}` }; },
});

test("caps: no channel and language ever goes past its weekly cap, counted from the record in the repo", async () => {
  const dir = contentDir(allPassed());
  const posted = [];
  const channels = Object.entries(MATRIX).map(([id]) => fakeChannel(id, ["bluesky", "mastodon", "x", "threads", "linkedin"].includes(id) ? "social" : "article", posted));
  const days = 21;
  for (let i = 0; i < days; i++) {
    const date = addDays(START, i);
    await writeDay({ contentDir: dir, date, writer: fakeWriter(), bundle, topics, meter: meter(), log: () => {} });
    await publishDay({ contentDir: dir, date, env: { HASHNODE_ENABLED: "1" }, bundle, channels, fetch: noNetwork().fetch, log: () => {} });
  }
  for (const [id, caps] of Object.entries(MATRIX)) for (const [lang, cap] of Object.entries(caps)) {
    const dates = posted.filter((p) => p.id === id && p.lang === lang).map((p) => p.date);
    assert.ok(dates.length > 0, `${id}:${lang} never posted`);
    for (let i = 0; i < days; i++) {
      const end = addDays(START, i), start = addDays(end, -6);
      const n = dates.filter((d) => d >= start && d <= end).length;
      assert.ok(n <= cap, `${id}:${lang} posted ${n} in the week to ${end} (cap ${cap})`);
    }
    assert.equal(new Set(dates).size, dates.length, `${id}:${lang} at most one a day`);
  }
  // the same counts come from the repo record alone
  for (const it of loadItems(join(dir, "daily"))) for (const [ch, rec] of Object.entries(it.meta.published ?? {})) assert.ok(rec.url && rec.at, `${ch} record`);
  assert.equal(capAllows({ items: loadItems(join(dir, "daily")), channel: "devto", lang: "en", date: addDays(START, days - 1) }).ok, false);
});

/** A fake of Dev.to, Bluesky and Mastodon that keeps what was posted. */
function fakeServices() {
  const calls = [];
  const devto = [], bsky = [], masto = [];
  const fetch = async (url, init = {}) => {
    url = String(url);
    const method = init.method ?? "GET";
    calls.push({ url, method, headers: init.headers ?? {}, body: init.body });
    const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { "content-type": "application/json" } });
    if (url.startsWith("https://dev.to/api/articles/me/all")) return json(devto);
    if (url === "https://dev.to/api/articles" && method === "POST") {
      const a = JSON.parse(init.body).article;
      const made = { id: devto.length + 1, title: a.title, url: `https://dev.to/ains/${devto.length + 1}`, published: true };
      devto.push(made);
      return json(made, 201);
    }
    if (url.endsWith("/xrpc/com.atproto.server.createSession")) return json({ accessJwt: "jwt-1", did: "did:plc:me", handle: "me.test" });
    if (url.includes("/xrpc/com.atproto.repo.listRecords")) return json({ records: bsky.map((r) => ({ uri: r.uri, value: r.record })) });
    if (url.endsWith("/xrpc/com.atproto.repo.createRecord")) {
      const b = JSON.parse(init.body);
      const r = { uri: `at://did:plc:me/app.bsky.feed.post/r${bsky.length + 1}`, record: b.record };
      bsky.push(r);
      return json({ uri: r.uri, cid: "c" });
    }
    if (url.endsWith("/api/v1/accounts/verify_credentials")) return json({ id: "42" });
    if (url.includes("/api/v1/accounts/42/statuses")) return json(masto.map((s) => ({ url: s.url, content: `<p>${s.status}</p>` })));
    if (url.endsWith("/api/v1/statuses") && method === "POST") {
      const b = JSON.parse(init.body);
      const s = { url: `https://masto.test/@me/${masto.length + 1}`, status: b.status };
      masto.push(s);
      return json({ id: String(masto.length), url: s.url });
    }
    return new Response("not found", { status: 404 });
  };
  return { fetch, calls, devto, bsky, masto };
}
const ENV = { DEVTO_API_KEY: "devto-secret", BSKY_HANDLE: "me.test", BSKY_APP_PASSWORD: "bsky-secret", MASTODON_URL: "https://masto.test", MASTODON_TOKEN: "masto-secret" };

test("idempotency: a re-run never posts twice, also when the record of the first run was lost", async () => {
  const dir = contentDir({ de: "passed" }); // en and de: Dev.to en, Bluesky en, Mastodon en and de
  await writeDays(dir, 1);
  const enFile = join(dir, "daily", START, "en.md");
  const deFile = join(dir, "daily", START, "de.md");
  const before = { en: readFileSync(enFile, "utf8"), de: readFileSync(deFile, "utf8") };
  const svc = fakeServices();
  const posts = () => svc.calls.filter((c) => c.method === "POST" && !c.url.endsWith("createSession")).length;
  const r1 = await publishDay({ contentDir: dir, date: START, env: ENV, bundle, fetch: svc.fetch, log: () => {} });
  assert.deepEqual(r1.errors, []);
  const first = posts();
  assert.ok(first >= 3, `posted ${first}`);
  assert.equal(svc.devto.length, 1);
  // the same day again: the record says it is done
  await publishDay({ contentDir: dir, date: START, env: ENV, bundle, fetch: svc.fetch, log: () => {} });
  assert.equal(posts(), first);
  // the commit of the record was lost: the channel's own list is read and the post is recorded, not repeated
  writeFileSync(enFile, before.en);
  writeFileSync(deFile, before.de);
  const r3 = await publishDay({ contentDir: dir, date: START, env: ENV, bundle, fetch: svc.fetch, log: () => {} });
  assert.equal(posts(), first, "nothing posted twice");
  assert.ok(r3.posted.every((p) => p.recovered), JSON.stringify(r3.posted));
  assert.equal(item(dir, START, "en").meta.published.devto.url, "https://dev.to/ains/1");
  // what was sent: canonical to the own-site page, the disclosure in the text, the link in social posts
  const sent = JSON.parse(svc.calls.find((c) => c.url === "https://dev.to/api/articles" && c.method === "POST").body).article;
  assert.equal(sent.canonical_url, pageUrl("en", item(dir, START, "en").meta.slug));
  assert.match(sent.body_markdown, /AI-assisted/);
  assert.ok(svc.bsky[0].record.text.includes(pageUrl("en", item(dir, START, "en").meta.slug)));
});

test("publishers are off unless their secrets exist; Hashnode also needs HASHNODE_ENABLED=1", async () => {
  const dir = contentDir(allPassed());
  await writeDays(dir, 1);
  const { fetch, calls } = noNetwork();
  const r = await publishDay({ contentDir: dir, date: START, env: { HASHNODE_PAT: "p", HASHNODE_PUBLICATION_ID: "pub" }, bundle, fetch, log: () => {} });
  assert.equal(calls.length, 0);
  assert.equal(r.posted.length, 0);
  assert.ok(r.skipped.some((s) => s.channel === "hashnode" && /HASHNODE_ENABLED/.test(s.reason)));
  assert.ok(r.skipped.some((s) => s.channel === "devto" && /DEVTO_API_KEY/.test(s.reason)));
});

test("every channel module posts through its API with the secret only in headers or body, and errors never show a secret", async () => {
  const dir = contentDir(allPassed());
  await writeDays(dir, 1);
  const secrets = {
    DEVTO_API_KEY: "s-devto", QIITA_TOKEN: "s-qiita", HATENA_ID: "me", HATENA_BLOG_ID: "me.hatenablog.com", HATENA_API_KEY: "s-hatena",
    CNBLOGS_USER: "me", CNBLOGS_TOKEN: "s-cnblogs", BSKY_HANDLE: "me.test", BSKY_APP_PASSWORD: "s-bsky", MASTODON_URL: "https://masto.test", MASTODON_TOKEN: "s-masto",
    X_API_KEY: "s-xk", X_API_SECRET: "s-xs", X_ACCESS_TOKEN: "s-xt", X_ACCESS_SECRET: "s-xa", THREADS_TOKEN: "s-threads",
    LINKEDIN_TOKEN: "s-li", LINKEDIN_PERSON_ID: "abc", HASHNODE_ENABLED: "1", HASHNODE_PAT: "s-hn", HASHNODE_PUBLICATION_ID: "pub",
  };
  // every service answers 500 with the request echoed back: the error must not carry a secret
  const echo = async (url, init = {}) => new Response(`failed for ${url} ${JSON.stringify(init.headers)} ${init.body}`, { status: 500 });
  const logs = [];
  await markIntents({ contentDir: dir, date: START, env: secrets, bundle, runId: "r1", log: () => {} });
  const r = await publishDay({ contentDir: dir, date: START, env: secrets, bundle, fetch: echo, runId: "r1", log: (s) => logs.push(s) });
  const ids = new Set(r.errors.map((e) => e.channel));
  for (const ch of CHANNELS.map((c) => c.id)) assert.ok(ids.has(ch), `${ch} did not try`);
  const out = JSON.stringify(r) + logs.join("\n");
  for (const [k, v] of Object.entries(secrets)) if (k.match(/KEY|TOKEN|PASSWORD|SECRET|PAT/)) {
    assert.ok(!out.includes(v), `${k} leaked`);
    assert.ok(!out.includes(Buffer.from(`me:${v}`).toString("base64")), `${k} leaked as basic auth`);
  }
});

test("dry run: write, check and publish make no network call and change no file", async () => {
  const dir = contentDir(allPassed());
  await writeDays(dir, 1);
  const before = snapshot(dir);
  const { fetch, calls } = noNetwork();
  const w = fakeWriter();
  const logs = [];
  await writeDay({ contentDir: dir, date: addDays(START, 1), writer: w, bundle, topics, meter: meter(), dryRun: true, log: (s) => logs.push(s) });
  const r = await publishDay({ contentDir: dir, date: START, env: { ...ENV, QIITA_TOKEN: "q" }, bundle, fetch, dryRun: true, log: (s) => logs.push(s) });
  await pastePack({ contentDir: dir, date: START, dryRun: true, log: (s) => logs.push(s) });
  assert.equal(w.calls.length, 0, "the writer was not called");
  assert.equal(calls.length, 0, "no network call");
  assert.deepEqual(snapshot(dir), before, "no file changed");
  assert.ok(r.wouldPost.length > 0);
  assert.ok(logs.some((s) => /Dry run/.test(s)));
});

test("dry run from the command line: exit 0, no file changed, no key needed", () => {
  const dir = contentDir(allPassed());
  const before = snapshot(dir);
  for (const script of ["write.mjs", "publish.mjs"]) {
    const r = spawnSync(process.execPath, [join(REPO, "scripts", "daily", script)], { env: { PATH: process.env.PATH, DRY_RUN: "1", CONTENT_DIR: dir, TODAY: START }, encoding: "utf8" });
    assert.equal(r.status, 0, `${script}: ${r.stderr}`);
    assert.match(r.stdout, /Dry run/);
  }
  assert.deepEqual(snapshot(dir), before);
});

test("paste pack: one weekly file for Juejin, CSDN and Velog, with only items whose language passed, and the AI label", async () => {
  const dir = contentDir({ ...allPassed(), ko: "pending" });
  await writeDays(dir, 3);
  const r = await pastePack({ contentDir: dir, date: addDays(START, 2), log: () => {} });
  const text = readFileSync(r.file, "utf8");
  assert.match(r.file, /paste-pack\/\d{4}-W\d{2}\.md$/);
  assert.match(text, /Juejin/);
  assert.match(text, /CSDN/);
  assert.match(text, /本文由AI辅助生成/);
  assert.match(text, /Velog[\s\S]*language gate/);
});

// ---------------------------------------------------------------- production language check

function fakeBrain({ wrongFor = [] } = {}) {
  const users = new Map(), deleted = [], calls = [];
  const fetch = async (url, init = {}) => {
    url = String(url);
    calls.push({ url, method: init.method, headers: init.headers });
    const json = (x, status = 200) => new Response(JSON.stringify(x), { status });
    const body = init.body ? JSON.parse(init.body) : {};
    if (url.endsWith("/v1/memories")) { (users.get(body.user_id) ?? users.set(body.user_id, []).get(body.user_id)).push(body.text); return json({ user_id: body.user_id, facts: [], superseded: [], units: 1 }); }
    if (url.endsWith("/v1/recall")) {
      const said = users.get(body.user_id) ?? [];
      const pick = wrongFor.some((l) => body.user_id.includes(`-${l.toLowerCase()}-`)) ? said[0] : said.at(-1);
      return json({ user_id: body.user_id, units: 1, facts: [{ id: "f1", fact: "a fact", source_text: pick }] });
    }
    if (init.method === "DELETE") { const id = url.split("/v1/users/")[1]; deleted.push(id); users.delete(id); return json({ user_id: id, deleted: true, receipt_id: "r" }); }
    return json({}, 404);
  };
  return { fetch, deleted, calls, users };
}

test("language check: write a home, then a move, recall, expect the new place; delete the user; set passed or failed", async () => {
  const dir = contentDir();
  const brain = fakeBrain({ wrongFor: ["ko"] });
  const r = await languageCheck({ apiKey: "ainsb_live_x", statePath: join(dir, "language_state.json"), fetch: brain.fetch, log: () => {}, now: new Date("2027-01-04T00:00:00Z") });
  const state = JSON.parse(readFileSync(join(dir, "language_state.json"), "utf8")).languages;
  assert.equal(state.ja.state, "passed");
  assert.equal(state.ko.state, "failed");
  assert.equal(r.results.length, LANGS.length);
  assert.equal(brain.deleted.length, LANGS.length, "every test user deleted");
  assert.equal(brain.users.size, 0);
  assert.ok(brain.calls.every((c) => c.headers?.authorization === "Bearer ainsb_live_x"));
});

test("language check: needs a key, refuses a test key (the sandbox proves nothing), changes nothing then", async () => {
  const dir = contentDir();
  const before = snapshot(dir);
  const { fetch, calls } = noNetwork();
  const a = await languageCheck({ apiKey: "", statePath: join(dir, "language_state.json"), fetch, log: () => {} });
  assert.equal(a.action, "skipped");
  await assert.rejects(languageCheck({ apiKey: "ainsb_test_abc", statePath: join(dir, "language_state.json"), fetch, log: () => {} }), /test key/);
  assert.equal(calls.length, 0);
  assert.deepEqual(snapshot(dir), before);
});

// ---------------------------------------------------------------- workflow

test("workflow: daily at 00:00 UTC, manual runs dry by default, records on the daily-content branch, language check weekly and only with its key", () => {
  const y = readFileSync(join(REPO, ".github", "workflows", "daily-articles.yml"), "utf8");
  assert.match(y, /cron: "0 0 \* \* 0,2,3,5,6"/);
  assert.match(y, /dry_run:[\s\S]*?default: true/);
  // the record lives on daily-content (unprotected, so the workflow's own token can push); nothing pushes to the code branch
  assert.match(y, /ref: daily-content\n\s+path: data/);
  assert.match(y, /CONTENT_DIR: \$\{\{ github\.workspace \}\}\/data\/content/);
  assert.ok(!/HEAD:\$GITHUB_REF_NAME|CONTENT_PUSH_TOKEN/.test(y), "no push to the code branch");
  assert.match(y, /AINS_PROD_TEST_KEY/);
  assert.match(y, /node --test "scripts\/daily\/\*\.test\.mjs"/);
  assert.ok(!/gemini-[a-z0-9.-]+/i.test(y.replace(/GEMINI_API_KEY/g, "")), "no writer id typed in the workflow");
});

// ---------------------------------------------------------------- review regressions

test("X and LinkedIn post only under a marker committed first; a marker left by another run blocks a second post", async () => {
  const dir = contentDir();
  await writeDays(dir, 1);
  const posted = [];
  const xFake = { id: "x", kind: "social", enabled: () => true, post: async (c) => { posted.push(c.lang); return { url: `https://x.test/${posted.length}` }; } };
  const run = (runId) => publishDay({ contentDir: dir, date: START, env: {}, bundle, channels: [xFake], fetch: noNetwork().fetch, runId, log: () => {} });
  const r0 = await run("r1");
  assert.equal(posted.length, 0, "no marker, no post");
  assert.ok(r0.skipped.some((s) => /marker/.test(s.reason)));
  await markIntents({ contentDir: dir, date: START, env: {}, bundle, channels: [xFake], runId: "r1", log: () => {} });
  assert.equal(item(dir, START, "en").meta.published.x.pending, true);
  await run("r1");
  assert.equal(posted.length, 1);
  assert.ok(item(dir, START, "en").meta.published.x.url);
  await run("r1");
  assert.equal(posted.length, 1, "recorded: not again");
  // the URL commit was lost but the marker was committed: a later run (another id) never posts it again
  const file = join(dir, "daily", START, "en.md");
  writeFileSync(file, setField(readFileSync(file, "utf8"), "published", { x: { pending: true, at: START, run: "r1" } }));
  await markIntents({ contentDir: dir, date: START, env: {}, bundle, channels: [xFake], runId: "r2", log: () => {} });
  const r3 = await run("r2");
  assert.equal(posted.length, 1);
  assert.ok(r3.skipped.some((s) => /by hand/.test(s.reason)));
  // and the marker counts toward the cap
  assert.equal(capAllows({ items: loadItems(join(dir, "daily")), channel: "x", lang: "en", date: START }).ok, false);
});

test("a record lost on an earlier day is read back from the channel's own list (caps stay right); links match exactly", async () => {
  const dir = contentDir({ de: "passed" });
  await writeDays(dir, 2);
  const svc = fakeServices();
  const d0 = START, d1 = addDays(START, 1);
  const enFile = join(dir, "daily", d0, "en.md");
  const before = readFileSync(enFile, "utf8");
  await publishDay({ contentDir: dir, date: d0, env: ENV, bundle, fetch: svc.fetch, log: () => {} });
  writeFileSync(enFile, before); // day 0's record was never committed
  const posts = () => svc.calls.filter((c) => c.method === "POST" && !c.url.endsWith("createSession")).length;
  const n = posts();
  await publishDay({ contentDir: dir, date: d1, env: ENV, bundle, fetch: svc.fetch, log: () => {} });
  const rec = item(dir, d0, "en").meta.published;
  assert.equal(rec.devto.url, "https://dev.to/ains/1");
  assert.equal(rec.bluesky.recovered, true);
  assert.equal(svc.calls.filter((c) => c.url.includes("/articles/me/all")).length <= 3, true, "one listing per channel and language per run");
  assert.ok(posts() > n);
  // a post for slug foo-bar is not taken for slug foo
  const { default: bsky } = await import("./channels/bluesky.mjs");
  const ctx = (slug) => ({ item: { meta: { slug } }, lang: "en", url: pageUrl("en", slug), env: ENV, fetch: svc.fetch, cache: {} });
  svc.bsky.push({ uri: "at://did:plc:me/app.bsky.feed.post/zz", record: { text: `x ${pageUrl("en", "foo-bar")}?ref=bluesky` } });
  assert.equal(await bsky.find(ctx("foo")), null);
  assert.ok(await bsky.find(ctx("foo-bar")));
});

test("checks cannot be dodged: full-width or hidden characters, spelled numbers, odd links, odd code fences, a reused title", async () => {
  const { en, ja, state } = await goodDay();
  const fail = (it, name, why) => assert.equal(checkItem(it, ctx(state, en)).results[name], "fail", why);
  for (const w of ["ｍｏｄｅｌ", "mo\u200Bdel", "Gem\u00ADini", "ｂｅｓｔ"]) fail(withProse(en, `A ${w} here.`), "banned", w);
  for (const n of ["It is ９７％ right.", "It took seventy-three tries.", "Five hundred calls."]) fail(withProse(en, n), "facts", n);
  fail(withProse(ja, "三十倍の速さ。"), "facts", "CJK numeral");
  for (const l of ["[docs](HTTPS://evil.example/x)", "[x](//evil.example)", "see evil.example.com now", "[a](https://github.com/union-mate/../attacker/repo)", "[a](javascript:alert)"]) fail(withProse(en, l), "links", l);
  assert.equal(checkItem(withProse(en, "See [docs](https://github.com/union-mate/ains-brain-sdk)."), ctx(state)).results.links, "pass");
  const code = {
    tilde: en.body.replace(/```ts\n/, "~~~ts\nawait brain.deleteEverything();\n~~~\n\n```ts\n"),
    unclosed: `${en.body}\n\n\`\`\`ts\nawait brain.wipe();\n`,
    indented: en.body.replace("\n## Dated facts", "\n    await brain.wipe();\n\n## Dated facts"),
    bracket: en.body.replace("brain.recall(", 'brain["recall"]('),
    dynamic: en.body.replace(/```ts\n/, '```ts\nconst m = await import("child_process");\n'),
  };
  for (const [why, body] of Object.entries(code)) fail({ ...en, body }, "code", why);
  assert.equal(checkItem(en, { ...ctx(state), titles: new Set([en.meta.title]) }).results.front_matter, "fail");
  for (const s of ["Store facts in the user's own language.", "Locale support is on."]) fail(withProse(en, s), "language_claims", s);
  fail(withProse(en, "Call POST /v2/memories or GET /memories."), "facts", "endpoint outside /v1");
});

test("cost cap: an unknown writer id needs explicit prices; bad prices are refused; an answer from an unpriced version stops the day", async () => {
  const { pricesFor } = await import("./writer.mjs");
  assert.ok(pricesFor("gemini-flash-latest", {}));
  assert.throws(() => pricesFor("some-unknown-writer", {}), /DAILY_PRICE_IN_PER_M/);
  assert.deepEqual(pricesFor("some-unknown-writer", { DAILY_PRICE_IN_PER_M: "2", DAILY_PRICE_OUT_PER_M: "9" }), { inPerM: 2, outPerM: 9, explicit: true });
  assert.throws(() => pricesFor("gemini-flash-latest", { DAILY_PRICE_IN_PER_M: "1,50", DAILY_PRICE_OUT_PER_M: "7.5" }), /price/);
  assert.throws(() => new CostMeter({ capUsd: 0.5, inPerM: NaN, outPerM: 7.5 }), /price/);
  const dir = contentDir(allPassed());
  const w = fakeWriter({ modelVersion: "a-pricier-writer-9" });
  w.versionPriced = () => false;
  const r = await writeDay({ contentDir: dir, date: START, writer: w, bundle, topics, meter: meter(), log: () => {} });
  assert.equal(w.calls.length, 1, "one call, then stop");
  assert.ok(r.skipped.some((s) => /cost cap/.test(s.reason)));
  assert.ok(!readFileSync(join(dir, "daily", START, "cost.json"), "utf8").includes("a-pricier-writer-9"), "the version is not written down");
});

test("code: a sample reads a write's result only after isPending (articles of 2026-12-14 and 2026-12-25)", async () => {
  const { en, state } = await goodDay();
  const code = (lines) => checkItem({ ...en, body: en.body.replace(/```ts\n[\s\S]*?```/, () => "```ts\n" + lines.join("\n") + "\n```") }, ctx(state)).results.code;
  const head = ['import { AinsBrain, isPending } from "ains-brain";', "const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });"];
  const write = 'const r = await brain.retain({ user_id: "user_1", text: "Hello." });';
  assert.equal(code([...head, write, "console.log(r.units);"]), "fail");
  assert.equal(code([...head, write.replace("const r", "const { units }"), "console.log(units);"]), "fail");
  assert.equal(code([...head, write, "if (isPending(r)) console.log(r.request_id);", "else console.log(r.units);"]), "pass");
  assert.equal(code([...head, write, "console.log(r);"]), "pass", "printing the whole answer reads no field");
});

test("facts: an example id the article's own code gives to an id is not a field name (held back 2026-12-25)", async () => {
  const { en, state } = await goodDay();
  const facts = (body) => checkItem({ ...en, body }, ctx(state)).results.facts;
  const code = (line) => en.body.replace(/```ts\n/, `\`\`\`ts\n${line}\n`);
  assert.notEqual(code("x"), en.body, "the sample article has a ts block");
  assert.equal(facts(code('const userId = "user_1";')), "pass");
  assert.equal(facts(code('const userId = "user_1";').replace(/\n## /, "\nThe id `user_1` is yours.\n\n## ")), "pass");
  assert.equal(facts(code('const who = "made_up";')), "fail", "a name without a number is still checked");
  assert.equal(facts(code('const key = "units_2";')), "fail", "a string that is not given to an id is still checked");
  assert.equal(facts(code('const x = { "units_2": 1 };')), "fail", "a quoted key is still checked");
  assert.equal(facts(code('const x = data["units_2"];')), "fail", "a looked-up field is still checked");
  assert.equal(facts(en.body.replace(/\n## /, "\nRead units_2 next.\n\n## ")), "fail", "prose alone is still checked");
});

test("facts: a variable the article's own code declares may be named in prose; its members and other names are still checked", async () => {
  const { en, state } = await goodDay();
  const name = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/.exec(en.body)?.[1];
  assert.ok(name, "the sample article declares a variable");
  assert.equal(checkItem(withProse(en, `Here \`${name}\` holds the answer.`), ctx(state)).results.facts, "pass");
  assert.equal(checkItem(withProse(en, `Read \`${name}.madeUpThing\` next.`), ctx(state)).results.facts, "fail");
  assert.equal(checkItem(withProse(en, "Then `neverDeclaredHere` is printed."), ctx(state)).results.facts, "fail");
});

test("facts: an example id may be words only when the code gives it to an id (held back 2026-12-22)", async () => {
  const { en, state } = await goodDay();
  const facts = (line) => checkItem({ ...en, body: en.body.replace(/```ts\n/, `\`\`\`ts\n${line}\n`) }, ctx(state)).results.facts;
  assert.equal(facts('const x = { to_user_id: "delegate_user" };'), "pass");
  assert.equal(facts('const x = { asUserId: "delegate_user" };'), "pass");
  assert.equal(facts('const x = { delegate_user: "a" };'), "fail", "a key is still checked");
  assert.equal(facts('const who = "delegate_user";'), "fail", "a string that is not given to an id is still checked");
});

test("code: a call may take a constant object the sample declares; its fields are still checked (held back 2026-12-26)", async () => {
  const { en, state } = await goodDay();
  const code = (lines) => checkItem({ ...en, body: en.body.replace(/```ts\n[\s\S]*?```/, () => "```ts\n" + lines.join("\n") + "\n```") }, ctx(state)).results.code;
  const head = ['import { AinsBrain } from "ains-brain";', "const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });"];
  const call = "console.log(await brain.retain(payload));";
  assert.equal(code([...head, 'const payload = { user_id: "user-42", text: "Hello {there}." };', call]), "pass");
  assert.equal(code([...head, 'const payload = { user_id: "user-42", body: "Hello." };', call]), "fail", "a field the call does not take");
  assert.equal(code([...head, call]), "fail", "never declared");
  assert.equal(code([...head, 'const payload = "Hello.";', call]), "fail", "not an object");
  assert.equal(code([...head, 'let payload = { user_id: "user-42", text: "Hello." };', call]), "fail", "it could change");
  assert.equal(code([...head, 'const payload = { user_id: "user-42", text: "Hello." };', 'payload.body = "x";', call]), "fail", "changed after");
  assert.equal(code([...head, 'const payload = { user_id: "user-42", text: "Hello." };', 'const payload = { body: "x" };', call]), "fail", "declared twice");
});

/** A fake writer whose first `bad` English answers fail the length check. */
function badSource(bad) {
  const w = fakeWriter(), good = w.generate.bind(w);
  let n = 0;
  w.generate = async (req) => {
    const r = await good(req);
    if (!/source$/.test(req.task) || ++n > bad) return r;
    return { ...r, text: JSON.stringify({ ...JSON.parse(r.text), body_markdown: "## Too short\n\nNothing here." }) };
  };
  return w;
}

test("a day whose English article fails is not translated or posted, and a rerun writes the same topic again", async () => {
  const dir = contentDir(allPassed());
  const run = (writer) => writeDay({ contentDir: dir, date: START, writer, bundle, topics, meter: meter(), log: () => {} });
  const w = badSource(Infinity);
  await run(w);
  assert.deepEqual(w.calls, ["source", "repair_source", "repair_source", "source", "repair_source", "repair_source"]);
  const first = item(dir, START, "en");
  assert.equal(first.meta.publish, false);
  assert.ok(first.meta.checks.reasons.length, "the record says why");
  assert.deepEqual(readdirSync(join(dir, "daily", START)).sort(), ["cost.json", "en.md"]);
  await run(fakeWriter());
  assert.equal(item(dir, START, "en").meta.publish, true);
  assert.equal(item(dir, START, "en").meta.topic, first.meta.topic);
  assert.equal(item(dir, START, "ja").meta.publish, true);
});

test("a second draft is written when the first cannot be repaired", async () => {
  const dir = contentDir(allPassed());
  const w = badSource(3);
  await writeDay({ contentDir: dir, date: START, writer: w, bundle, topics, meter: meter(), log: () => {} });
  assert.deepEqual(w.calls.slice(0, 5), ["source", "repair_source", "repair_source", "source", "translate"]);
  assert.equal(item(dir, START, "en").meta.publish, true);
});

test("facts copied for the writer hold no test records", () => {
  const text = readFileSync(join(REPO, "content", "facts", "features.json"), "utf8");
  assert.ok(JSON.parse(text).features.length > 5);
  assert.doesNotMatch(text, /"tests"|"passed"|research\/|RESULTS\.md/);
  assert.doesNotMatch(text, /test runs?\b|of (forty|ninety)/i, "known gaps carry no test counts");
  assert.doesNotMatch(text, /\{(gateway|billing|console)\./, "configured numbers are filled in");
});

test("the writer is given its use case's own docs page to link, and is not asked for a json block", () => {
  const pages = new Set(bundle.raw.pages.pages.map((p) => p.slug));
  for (const t of topics) assert.ok(pages.has(t.use_case), `${t.id}: no page for ${t.use_case}`);
  const { system } = requestFor("source", { topic: topics[0], bundle, date: START });
  assert.ok(system.includes(`/docs/use-cases/${topics[0].use_case} `));
  assert.match(system, /no ```json block/);
});

test("facts: an article gives no test results (published 2026-12-29)", async () => {
  const { en, state } = await goodDay();
  const facts = (line) => checkItem(withProse(en, line), ctx(state)).reasons.filter((r) => /test result given/.test(r)).length > 0;
  assert.ok(facts("One of 40 corrections in four live test runs was lost while we were releasing a new version."));
  assert.ok(facts("It got 39 out of 40 right."));
  assert.ok(!facts("A correction was lost while we were releasing a new version."));
  assert.ok(!facts("The player joined in the middle of 2026 and is one of our testers."));
});

test("language claims: the everyday French and Spanish word for local is not one (French held back 2026-12-29)", () => {
  assert.deepEqual(languageClaimsIn("la taverne locale", "fr"), []);
  assert.deepEqual(languageClaimsIn("tiendas locales", "es"), []);
  assert.deepEqual(languageClaimsIn("every locale", "en"), ["locale"]);
  assert.equal(languageClaimsIn("toutes les langues", "fr").length, 1);
});

test("no health example: neither a topic nor an article (our Terms do not allow health data)", async () => {
  assert.doesNotMatch(readFileSync(join(REPO, "content", "topics.json"), "utf8"), /clinic|patient/i);
  const { en, state } = await goodDay();
  assert.equal(checkItem(withProse(en, "The clinic calls its patients."), ctx(state)).results.banned, "fail");
  assert.equal(checkItem(withProse(en, "The salon calls its clients."), ctx(state)).results.banned, "pass");
});

test("topics come from this branch: an old copy on the data branch cannot bring a retired topic back", () => {
  const dir = contentDir(allPassed());
  writeFileSync(join(dir, "topics.json"), JSON.stringify({ topics: [{ id: "retired-topic", product: "brain", kind: "use-case", facts: [] }] }));
  const r = spawnSync(process.execPath, [join(REPO, "scripts", "daily", "write.mjs")], { env: { PATH: process.env.PATH, DRY_RUN: "1", CONTENT_DIR: dir, TODAY: "2026-12-30", DAILY_PRODUCT: "brain" }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /topic (?!retired-topic)[a-z0-9-]+/);
});
