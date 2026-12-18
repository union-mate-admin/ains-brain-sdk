// Offline tests for multi-product daily articles and the Project Mate profile.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

import { LANGS, MATRIX, addDays, pageUrl } from "./config.mjs";
import { PRODUCTS, productOf, productForDate } from "./products.mjs";
import { loadProductBundle } from "./bundle.mjs";
import { bannedIn } from "./rules.mjs";
import { checkItem, checkSocial, checkDay } from "./check.mjs";
import { fakeWriter, CostMeter } from "./writer.mjs";
import { writeDay, pickTopic, requestFor } from "./write.mjs";
import { publishDay, capAllows } from "./publish.mjs";
import { loadItems } from "./record.mjs";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const pmBundle = loadProductBundle(REPO, "project-mate");
const brainBundle = loadProductBundle(REPO, "brain");
const pmTopics = JSON.parse(readFileSync(join(REPO, "content", "products", "project-mate", "topics.json"), "utf8")).topics;
const brainTopics = JSON.parse(readFileSync(join(REPO, "content", "topics.json"), "utf8")).topics;
const TUE = "2027-01-05"; // Tuesday -> project-mate

function contentDir(states = {}) {
  const dir = mkdtempSync(join(tmpdir(), "daily-pm-"));
  mkdirSync(join(dir, "daily"), { recursive: true });
  const languages = Object.fromEntries(LANGS.map((l) => [l, { state: states[l] ?? (l === "en" ? "passed" : "pending") }]));
  writeFileSync(join(dir, "language_state.json"), JSON.stringify({ languages }, null, 2));
  return dir;
}
const allPassed = () => Object.fromEntries(LANGS.map((l) => [l, "passed"]));
const meter = () => new CostMeter({ capUsd: 0.5, inPerM: 1.5, outPerM: 7.5 });
const item = (dir, date, lang) => loadItems(join(dir, "daily")).find((x) => x.date === date && x.lang === lang);
const withProse = (it, extra) => ({ ...it, body: it.body.replace(/\n## /, `\n${extra}\n\n## `) });

// ---------------------------------------------------------------- rotation and profiles

test("product rotation: 5-day UTC epoch cycle (40% PM / 60% Brain) avoids cap phase-lock; DAILY_PRODUCT overrides; prototype-safe", () => {
  const seq = Array.from({ length: 10 }, (_, i) => productForDate(addDays("2027-01-03", i)).id);
  assert.equal(seq.filter((p) => p === "project-mate").length, 4);
  assert.equal(seq.filter((p) => p === "brain").length, 6);
  for (let i = 1; i < seq.length; i++) assert.ok(!(seq[i] === "project-mate" && seq[i - 1] === "project-mate"), "never two project-mate days back-to-back");

  assert.equal(productForDate("2027-01-04", { DAILY_PRODUCT: "auto" }).id, productForDate("2027-01-04").id);
  assert.equal(productForDate("2027-01-04", { DAILY_PRODUCT: "project-mate" }).id, "project-mate");
  assert.equal(productForDate("2027-01-05", { DAILY_PRODUCT: "brain" }).id, "brain");
  for (const bad of ["unknown-prod", "toString", "constructor", "__proto__"]) {
    assert.throws(() => productOf(bad), /unknown product/, bad);
    assert.throws(() => productForDate("2027-01-05", { DAILY_PRODUCT: bad }), /unknown product/, bad);
  }

  // Simulate 35 days from every starting day of the week: neither Brain nor Project Mate is ever starved on cap-2 or cap-3 channels
  for (let offset = 0; offset < 7; offset++) {
    const start = addDays("2026-12-18", offset);
    for (const [channel, lang] of [["devto", "en"], ["qiita", "ja"]]) {
      const items = [];
      let brainPosted = 0, pmPosted = 0;
      for (let i = 0; i < 35; i++) {
        const d = addDays(start, i);
        const prod = productForDate(d).id;
        const ok = capAllows({ items, channel, lang, date: d }).ok;
        const rec = { date: d, lang, meta: { product: prod, published: ok ? { [channel]: { at: d, url: "https://x.test/1" } } : {} } };
        items.push(rec);
        if (ok) { if (prod === "project-mate") pmPosted++; else brainPosted++; }
      }
      assert.ok(brainPosted > 0 && pmPosted > 0, `starvation on ${channel}:${lang} starting ${start}: brain=${brainPosted}, pm=${pmPosted}`);
    }
  }
});

// ---------------------------------------------------------------- facts bundle and topics

test("project-mate facts bundle: all files exist, OpenAPI routes & fields load, zero banned words in facts", () => {
  const dir = PRODUCTS["project-mate"].factsDir(REPO);
  for (const f of ["product.json", "prices.json", "limits.json", "openapi.tracker.json", "manifest.json"]) {
    assert.ok(existsSync(join(dir, f)), f);
  }
  assert.equal(pmBundle.codeMode, "rest-http");
  assert.ok(pmBundle.endpointOk("POST", "/tracker/v1/items/assign-next"));
  assert.ok(pmBundle.endpointOk("PATCH", "/tracker/v1/items/DEMO-1"));
  assert.ok(pmBundle.endpointOk("POST", "/tracker/v1/mcp"));
  assert.ok(!pmBundle.endpointOk("DELETE", "/tracker/v1/projects"));
  assert.ok(!pmBundle.endpointOk("POST", "/tracker/v1/telepathy"));
  assert.ok(pmBundle.fields.has("expected_version") && pmBundle.fields.has("lease_until") && pmBundle.fields.has("assign_next"));
  assert.ok(pmBundle.numberOk("900") && pmBundle.numberOk("304") && pmBundle.numberOk("0.00005") && !pmBundle.numberOk("999.37"));

  // None of our authored fact files should contain Project Mate banned words (e.g. "AI", "best", "Gitea")
  for (const f of ["product.json", "prices.json", "limits.json"]) {
    const rawText = readFileSync(join(dir, f), "utf8");
    const hits = bannedIn(rawText, { lang: "en", product: pmBundle.product });
    assert.deepEqual(hits, [], `${f} contained banned words: ${hits.join(", ")}`);
  }
});

test("project-mate topic bank: >=26 unique topics, slugs <=51 chars, valid endpoints, MCP tools, facts, and 60-day spacing", () => {
  assert.ok(pmTopics.length >= 26, `${pmTopics.length} topics`);
  assert.equal(new Set(pmTopics.map((t) => t.id)).size, pmTopics.length, "unique ids");
  const mcpSet = new Set(pmBundle.raw.product.mcp.tools);
  for (const t of pmTopics) {
    assert.ok(t.id.length <= 51, `slug too long for blog plugin: ${t.id}`);
    assert.match(t.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, t.id);
    assert.ok(t.endpoints?.length, `${t.id} missing endpoints`);
    for (const ep of t.endpoints) {
      const [method, path] = ep.split(" ");
      assert.ok(pmBundle.endpointOk(method, path), `${t.id}: bad endpoint ${ep}`);
    }
    for (const tool of t.mcp_tools ?? []) assert.ok(mcpSet.has(tool), `${t.id}: unknown MCP tool ${tool}`);
    assert.ok(t.facts.length && t.facts.every((r) => pmBundle.resolve(r) !== undefined), `${t.id}: unresolved fact in ${t.facts}`);
    const hits = bannedIn(`${t.label}\n${t.angle_title}\n${t.angle}`, { lang: "en", product: pmBundle.product });
    assert.deepEqual(hits, [], `${t.id} topic text has banned words: ${hits.join(", ")}`);
  }
  // 3 Project Mate days per week (Tue/Thu/Sat) for 1 year must never repeat within 60 days
  const used = [];
  for (let i = 0; i < 365; i++) {
    const date = addDays(TUE, i);
    if (productForDate(date).id !== "project-mate") continue;
    const t = pickTopic(pmTopics, used, date);
    const last = used.filter((u) => u.topic === t.id).at(-1);
    if (last) assert.ok(addDays(last.date, 60) <= date, `${t.id} repeated on ${last.date} and ${date}`);
    used.push({ topic: t.id, date });
  }
});

// ---------------------------------------------------------------- writing and checks

test("project-mate writeDay: writes en + ja only, sets product front matter, passes checks even with ja pending", async () => {
  const dir = contentDir({ ja: "pending" });
  const r = await writeDay({ contentDir: dir, date: TUE, writer: fakeWriter(), bundle: pmBundle, topics: pmTopics, meter: meter(), product: "project-mate", log: () => {} });
  assert.equal(r.product, "project-mate");
  const files = readdirSync(join(dir, "daily", TUE)).filter((f) => f.endsWith(".md")).sort();
  assert.deepEqual(files, ["en.md", "ja.md"]);

  const en = item(dir, TUE, "en");
  const ja = item(dir, TUE, "ja");
  assert.equal(en.meta.product, "project-mate");
  assert.equal(ja.meta.product, "project-mate");
  assert.equal(en.meta.checks.pass, true, JSON.stringify(en.meta.checks.reasons));
  assert.equal(ja.meta.checks.pass, true, JSON.stringify(ja.meta.checks.reasons));
  assert.equal(en.meta.publish, true);
  assert.equal(ja.meta.publish, true);
  assert.match(en.body, /https:\/\/dev-brain\.ai-no-te\.io\/\?product=project-mate&ref=blog-/);

  const social = JSON.parse(readFileSync(join(dir, "daily", TUE, "social.json"), "utf8"));
  for (const k of Object.keys(social)) {
    const lang = k.split(":")[1];
    assert.ok(["en", "ja"].includes(lang), `unexpected social lang ${k}`);
    assert.equal(social[k].ok, true, `${k}: ${social[k].reasons}`);
  }

  // checkDay auto-resolves project-mate bundle from front matter without passing bundle explicitly
  const rechecked = checkDay({ contentDir: dir, date: TUE, dryRun: true, log: () => {} });
  assert.equal(rechecked.length, 2);
  assert.ok(rechecked.every((c) => c.pass), JSON.stringify(rechecked));
});

test("project-mate word rules: blocks AI, engine names & site forbidden words; allows ai-no-te.io and English invite (still blocks French invite)", async () => {
  const dir = contentDir(allPassed());
  await writeDay({ contentDir: dir, date: TUE, writer: fakeWriter(), bundle: pmBundle, topics: pmTopics, meter: meter(), product: "project-mate", log: () => {} });
  const en = item(dir, TUE, "en");
  const ja = item(dir, TUE, "ja");
  const state = JSON.parse(readFileSync(join(dir, "language_state.json"), "utf8"));
  const ctx = (source) => ({ bundle: pmBundle, languageState: state, source });

  for (const w of [
    "AI", "an ai assistant", "A.I.", "AIボード", "生成AI", "人工知能", "aiエージェント", "Aiツール", "a.i.ツール",
    "AI-no-te.io", "my-ai.ai-no-te.io",
    "Gitea", "Forgejo", "SQLite", "Litestream", "Giteaベース", "Forgejoサーバー", "SQLiteデータベース", "Litestreamで同期",
    "埋め込み", "dependency graph", "graph表示", "layer構造", "score計算", "embedding生成", "score", "layer",
    "Google", "Firebase", "ジェミナイ", "ファイアベース", "アンソロピック",
  ]) {
    const target = /[\u3040-\u30ff\u4e00-\u9fff]/.test(w) ? ja : en;
    const r = checkItem(withProse(target, `This mentions ${w} here.`), ctx(target === ja ? en : undefined));
    assert.equal(r.results.banned, "fail", `should block: ${w}`);
  }

  // English "invite" is allowed for Project Mate, while French "invite" and Brain "invite" stay blocked
  assert.equal(checkItem(withProse(en, "Owners can invite external collaborators with a 7-day email link."), ctx()).results.banned, "pass");
  assert.ok(bannedIn("Une invite claire.", { lang: "fr", product: pmBundle.product }).length > 0, "French invite must stay blocked");
  assert.ok(bannedIn("Send an invite.", { lang: "en", product: brainBundle.product }).length > 0, "Brain invite stays blocked");

  // Social post allows appended AI_LABEL while blocking "AI" in core copy
  const url = pageUrl("en", en.meta.slug);
  const okSocial = checkSocial(
    { channel: "bluesky", lang: "en", core: "Keep coding agents off the same task with leases.", text: `Keep coding agents off the same task with leases.\n\nAI-assisted\n${url}?ref=bluesky`, url },
    { bundle: pmBundle, record: [], languageState: state },
  );
  assert.equal(okSocial.pass, true, JSON.stringify(okSocial.reasons));

  const badSocial = checkSocial(
    { channel: "bluesky", lang: "en", core: "Keep AI agents off the same task with leases.", text: `Keep AI agents off the same task with leases.\n\nAI-assisted\n${url}?ref=bluesky`, url },
    { bundle: pmBundle, record: [], languageState: state },
  );
  assert.equal(badSocial.pass, false);
  assert.ok(badSocial.reasons.some((x) => /banned word: AI/.test(x)), JSON.stringify(badSocial.reasons));

  // Translated bash # comment line keeps structure check green
  const jaCommented = { ...ja, body: ja.body.replace("# Use a free test key from the console", "# コンソールで無料のテストキーを発行する") };
  assert.equal(checkItem(jaCommented, ctx(en)).results.structure, "pass");
});

test("project-mate code and endpoint checks: rejects bad curl routes, foreign hosts, shell operators, bad JSON keys and disallowed languages", async () => {
  const dir = contentDir(allPassed());
  await writeDay({ contentDir: dir, date: TUE, writer: fakeWriter(), bundle: pmBundle, topics: pmTopics, meter: meter(), product: "project-mate", log: () => {} });
  const en = item(dir, TUE, "en");
  const state = JSON.parse(readFileSync(join(dir, "language_state.json"), "utf8"));
  const ctx = { bundle: pmBundle, languageState: state };

  // Bad /tracker/v1/... endpoint in prose & full API URLs, and tightened PLACEHOLDER_ID
  assert.equal(checkItem(withProse(en, "Call POST /tracker/v1/telepathy to sync."), ctx).results.facts, "fail");
  assert.equal(checkItem(withProse(en, "See https://projects.ai-no-te.io/tracker/v1/hallucinated-route for details."), ctx).results.facts, "fail");
  assert.equal(checkItem(withProse(en, "Pass `req_id` in the body."), ctx).results.facts, "fail", "req_id must not be exempted");
  assert.equal(checkItem(withProse(en, "Call GET /tracker/v1/projects with `ainsb_test_demo`, `ainsb_test_`, `req_01`, `true` or `false`."), ctx).results.facts, "pass");

  // Valid MCP JSON block with handoff_note, query filters & MCP envelope keys passes
  const mcpJson = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "release", arguments: { id: "DEMO-1", handoff_note: "Ready for review", q: "launch", owner: "maria", cursor: "c1" } },
  }, null, 2);
  assert.equal(checkItem({ ...en, body: `${en.body}\n\n\`\`\`json\n${mcpJson}\n\`\`\`\n` }, ctx).results.code, "pass");

  // Bad code blocks (including security review regression cases)
  const badCode = {
    "unknown curl path": en.body.replace("/tracker/v1/projects", "/tracker/v1/nonexistent"),
    "wrong HTTP method": en.body.replace('curl -X POST "https://projects.ai-no-te.io/tracker/v1/projects"', 'curl -X DELETE "https://projects.ai-no-te.io/tracker/v1/projects"'),
    "foreign curl host": en.body.replace("https://projects.ai-no-te.io/tracker/v1/projects", "https://evil.example.com/tracker/v1/projects"),
    "shell chaining with space": en.body.replace("export AINS_API_KEY=ainsb_test_demo", "export AINS_API_KEY=ainsb_test_demo; whoami"),
    "export chaining no space": en.body.replace("export AINS_API_KEY=ainsb_test_demo", "export AINS_API_KEY=ainsb_test_demo;whoami"),
    "export subshell": en.body.replace("export AINS_API_KEY=ainsb_test_demo", "export AINS_API_KEY=$(whoami)"),
    "export backtick": en.body.replace("export AINS_API_KEY=ainsb_test_demo", "export AINS_API_KEY=`whoami`"),
    "export pipe": en.body.replace("export AINS_API_KEY=ainsb_test_demo", "export AINS_API_KEY=x|sh"),
    "unquoted backslash-quote injection": en.body.replace('-H "Content-Type: application/json"', '-H \\"x;whoami;#"'),
    "duplicate -d file read": en.body.replace('-d \'{"key":"DEMO","name":"Demo board"}\'', '-d @/etc/passwd -d \'{"key":"DEMO","name":"Demo board"}\''),
    "missing -X value": en.body.replace('curl -X POST "https://projects.ai-no-te.io/tracker/v1/projects"', 'curl "https://projects.ai-no-te.io/tracker/v1/projects" -X'),
    "empty -X value": en.body.replace('curl -X POST', 'curl -X ""'),
    "primitive JSON curl body": en.body.replace('-d \'{"key":"DEMO","name":"Demo board"}\'', "-d '123'"),
    "userinfo in curl URL": en.body.replace("https://projects.ai-no-te.io/tracker/v1/projects", "https://user:pass@projects.ai-no-te.io/tracker/v1/projects"),
    "unknown curl query param": en.body.replace("https://projects.ai-no-te.io/tracker/v1/projects", "https://projects.ai-no-te.io/tracker/v1/projects?bogus_param=99999"),
    "mid-continuation comment": en.body.replace('  -H "Authorization: Bearer $AINS_API_KEY" \\', '# mid-command comment\n  -H "Authorization: Bearer $AINS_API_KEY" \\'),
    "arbitrary subshell": en.body.replace("$(uuidgen)", "$(whoami)"),
    "disallowed curl flag": en.body.replace('curl -X POST', 'curl -o /tmp/out -X POST'),
    "unknown curl JSON key": en.body.replace('"name":"Demo board"', '"magic_key":"Demo board"'),
    "unknown json block key": en.body.replace('"priority": "high"', '"fake_field": "high"'),
    "disallowed ts block": en.body.replace("```bash", "```ts"),
  };
  for (const [why, body] of Object.entries(badCode)) {
    const r = checkItem({ ...en, body }, ctx);
    assert.equal(r.results.code, "fail", `expected code failure for: ${why}`);
  }
});

test("back-translation & indexing stay isolated per (product, lang): Brain ja history never skips Project Mate warm-up or de-indexes it", async () => {
  const dir = contentDir(allPassed());
  // Write 10 Brain days -> Brain ja hits 10 passing back-translations and becomes index: true
  for (let i = 0; i < 10; i++) {
    await writeDay({ contentDir: dir, date: addDays("2027-01-01", i), writer: fakeWriter(), bundle: brainBundle, topics: brainTopics, meter: meter(), product: "brain", log: () => {} });
  }
  assert.equal(item(dir, "2027-01-10", "ja").meta.index, true);

  // First Project Mate day must still run back-translation (warm-up) and stay index: false
  await writeDay({ contentDir: dir, date: "2027-01-11", writer: fakeWriter(), bundle: pmBundle, topics: pmTopics, meter: meter(), product: "project-mate", log: () => {} });
  const pmJa1 = item(dir, "2027-01-11", "ja");
  assert.equal(pmJa1.meta.back_translation.checked, true);
  assert.equal(pmJa1.meta.index, false, "Project Mate ja needs its own 10 back-translation passes before indexing");

  // Write 9 more Project Mate days so Project Mate ja reaches 10 passes -> index: true
  for (let i = 1; i < 10; i++) {
    await writeDay({ contentDir: dir, date: addDays("2027-01-11", i), writer: fakeWriter(), bundle: pmBundle, topics: pmTopics, meter: meter(), product: "project-mate", log: () => {} });
  }
  assert.equal(item(dir, "2027-01-11", "ja").meta.index, true);

  // A failed Brain ja back-translation must NOT de-index Project Mate ja items
  await writeDay({ contentDir: dir, date: "2027-01-21", writer: fakeWriter({ backScore: 0.2 }), bundle: brainBundle, topics: brainTopics, meter: meter(), product: "brain", log: () => {} });
  assert.equal(item(dir, "2027-01-10", "ja").meta.index, false, "Brain ja de-indexed after Brain failure");
  assert.equal(item(dir, "2027-01-11", "ja").meta.index, true, "Project Mate ja stays indexed");
});

// ---------------------------------------------------------------- publishing: product tags & shared weekly caps

test("publishing: Project Mate uses Project Mate tags on Dev.to/Qiita and shares weekly caps with Brain", async () => {
  const dir = contentDir(allPassed());
  const mon = "2027-01-04"; // Brain
  const tue = "2027-01-05"; // Project Mate
  const thu = "2027-01-07"; // Project Mate
  const fri = "2027-01-08"; // Brain

  await writeDay({ contentDir: dir, date: mon, writer: fakeWriter(), bundle: brainBundle, topics: brainTopics, meter: meter(), product: "brain", log: () => {} });
  await writeDay({ contentDir: dir, date: tue, writer: fakeWriter(), bundle: pmBundle, topics: pmTopics, meter: meter(), product: "project-mate", log: () => {} });
  await writeDay({ contentDir: dir, date: thu, writer: fakeWriter(), bundle: pmBundle, topics: pmTopics, meter: meter(), product: "project-mate", log: () => {} });
  await writeDay({ contentDir: dir, date: fri, writer: fakeWriter(), bundle: brainBundle, topics: brainTopics, meter: meter(), product: "brain", log: () => {} });

  const devtoSent = [];
  const qiitaSent = [];
  const fetch = async (url, init = {}) => {
    url = String(url);
    const method = init.method ?? "GET";
    const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { "content-type": "application/json" } });
    if (url.startsWith("https://dev.to/api/articles/me/all")) return json([]);
    if (url === "https://dev.to/api/articles" && method === "POST") {
      const a = JSON.parse(init.body).article;
      devtoSent.push(a);
      return json({ id: devtoSent.length, url: `https://dev.to/ains/${devtoSent.length}` }, 201);
    }
    if (url.startsWith("https://qiita.com/api/v2/authenticated_user/items")) return json([]);
    if (url === "https://qiita.com/api/v2/items" && method === "POST") {
      const b = JSON.parse(init.body);
      qiitaSent.push(b);
      return json({ id: String(qiitaSent.length), url: `https://qiita.com/ains/${qiitaSent.length}` }, 201);
    }
    return new Response("not found", { status: 404 });
  };
  const env = { DEVTO_API_KEY: "devto-k", QIITA_TOKEN: "qiita-k" };

  for (const d of [mon, tue, thu, fri]) {
    const r = await publishDay({ contentDir: dir, date: d, env, fetch, log: () => {} });
    assert.deepEqual(r.errors, [], `${d}: ${JSON.stringify(r.errors)}`);
  }

  // Dev.to en cap is 2/week with spacing floor(7/2)=3 days -> Mon (Brain) + Thu (Project Mate), Tue & Fri skipped!
  const devtoEn = devtoSent.filter((a) => a.canonical_url.includes("/blog/en/"));
  assert.equal(devtoEn.length, 2, `expected 2 devto en posts in 1 week, got ${devtoEn.length}`);
  assert.deepEqual(devtoEn[0].tags, PRODUCTS.brain.tags.devto);
  assert.deepEqual(devtoEn[1].tags, PRODUCTS["project-mate"].tags.devto);

  // Qiita ja cap is 3/week with spacing floor(7/3)=2 days -> Mon (Brain) + Thu (Project Mate), Tue & Fri skipped!
  assert.equal(qiitaSent.length, 2, `expected 2 qiita ja posts (Mon + Thu), got ${qiitaSent.length}`);
  assert.deepEqual(qiitaSent[0].tags.map((t) => t.name), PRODUCTS.brain.tags.qiita);
  assert.deepEqual(qiitaSent[1].tags.map((t) => t.name), PRODUCTS["project-mate"].tags.qiita);
});

test("CLI dry-run and workflow: DAILY_PRODUCT=project-mate picks a project-mate topic and workflow exposes product input", () => {
  const dir = contentDir(allPassed());
  const r = spawnSync(process.execPath, [join(REPO, "scripts", "daily", "write.mjs")], {
    env: { PATH: process.env.PATH, DRY_RUN: "1", CONTENT_DIR: dir, TODAY: "2027-01-04", DAILY_PRODUCT: "project-mate" },
    encoding: "utf8",
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Dry run: 2027-01-04 \[project-mate\], topic pm-/);
  assert.match(r.stdout, /would write en, ja/);

  const req = requestFor("source", { topic: pmTopics[0], bundle: pmBundle, date: TUE, product: PRODUCTS["project-mate"] });
  assert.match(req.system, /NEVER write the word "AI"/);
  assert.match(req.system, /product=project-mate&ref=blog-/);

  const y = readFileSync(join(REPO, ".github", "workflows", "daily-articles.yml"), "utf8");
  assert.match(y, /product:[\s\S]*?options: \[auto, brain, project-mate\]/);
  assert.match(y, /DAILY_PRODUCT:/);
});
