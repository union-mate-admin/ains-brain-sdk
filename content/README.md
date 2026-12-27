# Articles

Two pipelines publish from this folder:

- **Daily articles** (`content/daily/`): one English article a day and seven translations, written from checked
  facts, posted to capped channels. Below.
- **Weekly articles** (`content/queue/`): hand-written use-case articles for Dev.to, one a week. After the daily part.

# Daily articles

Every day except Monday and Thursday (Project Mate's days, written by `ains-project-mate-sdk`), at 00:00 UTC,
`.github/workflows/daily-articles.yml` writes one English tutorial and translates it into
Japanese (`ja`), Simplified Chinese (`zh-Hans`), Korean (`ko`), Spanish (`es`), Portuguese, Brazil (`pt-BR`), German
(`de`) and French (`fr`). Every item is checked mechanically; an item that fails a check is not published, and the run
says why. The repository is the record.

## How it works

1. **Write** (`scripts/daily/write.mjs`). Picks the topic used longest ago from `content/topics.json` (98 topics;
   none repeats within 60 days). Gives the writer that topic, the facts it may cite (from `content/facts/`), the SDK's
   method signatures read from `ts/src/index.ts`, and the rules. Writes 600 to 900 words of tutorial with a TypeScript
   sample, then the seven translations. An English draft that fails the checks gets
   two repairs, then a second draft is written the same way. If that fails too, the day is held back: nothing is
   translated or posted, and the run ends as failed. Running that day again by hand (`day` input) writes the same topic
   anew. A translation gets one repair.
2. **Back-translation.** A translation is translated back to English and the writer scores whether the meaning
   matches the source (pass: same meaning and a score of 0.8 or more). Every item is checked until 10 in a row pass in
   that language, then 1 in 7. The result is stored in the item (`back_translation`). A failure blocks that item and
   starts the count of 10 again.
3. **Social posts.** For each language whose gate has passed, short posts are written fresh per channel and stored in
   `content/daily/<date>/social.json`. Each links to the own-site page and carries the language's AI label. A post
   that is a near-duplicate of any earlier post (MinHash of 4-character shingles, half or more in common; signatures in
   `content/daily/social_hashes.json`) is refused.
4. **Check** (`scripts/daily/check.mjs`). Stores the results in each item's front matter (below).
5. **Commit** the day's files; **mark** today's X and LinkedIn posts and commit the markers; **publish**
   (`scripts/daily/publish.mjs`); **commit** the posted URLs. The commits retry three times, and the first and last
   also run after a failure, so the record of what was spent and posted is kept.
6. **Paste pack** (`content/paste-pack/<ISO week>.md`): for Juejin, CSDN and Velog, which have no API, the week's newest
   item that passed, with its AI label, for a person to paste by hand (one a week each).
7. **Language check** (`scripts/daily/language-check.mjs`), weekly, only when `AINS_PROD_TEST_KEY` exists: for each
   language a fresh test end user writes "I live in X", then "I moved to Y last month"; recall must put Y first; the
   user is deleted. It sets `content/language_state.json` to `passed` or `failed`.

## The checks (every one must pass)

- Every check reads the text after NFKC normalization with invisible format characters removed, so full-width letters
  or zero-width spaces cannot hide a word or a number.
- **Banned words**, in all eight languages: the weekly list in `scripts/content-queue.mjs`, each language's terms for
  "model" and "prompt" (モデル, プロンプト, 模型, 提示词, 提示, 모델, 프롬프트, modelo, Modell, Prompt, modèle, invite),
  other products' and suppliers' names, and superlatives (`scripts/daily/rules.mjs`).
- **Facts**: every number, price, date, endpoint and field name appears in `content/facts/` (the OpenAPI spec included).
  Numbers must be written in digits: spelled-out numbers (eleven and up, in each language) fail.
- **Code**: only `import { ... } from "ains-brain"` with names the SDK exports, only methods of `AinsBrain` that exist
  in `ts/src/index.ts`, called the way their signatures say (an object for `retain`, `recall`, `correct`; an id string
  first for the user methods), with only the fields of each request type.
- **No language claims**: nothing says other languages work.
- **Links** only to `*.ai-no-te.io` (and `github.com/union-mate/`): any scheme case, protocol-relative links and bare
  domains are read too.
- **Code fences**: only closed ``` fences (no ~~~, no indented code), no calls through brackets, no `import()`.
- **Titles** are not reused within a language (posts are matched by title on some channels).
- **Length**: the source has 600 to 900 words of text; each translation keeps the same headings and code blocks
  (comment lines may be translated).
- **Language gate**: an item in a language whose state in `content/language_state.json` is not `passed` is never
  published. English starts `passed`; every other language starts `pending`.
- **Back-translation**, when the item needed one, passed.

Publishing runs every check again at the moment of posting, so editing `publish: true` by hand changes nothing.

## Files

`content/daily/<YYYY-MM-DD>/<lang>.md`:

```yaml
---
title: "..."
description: "..."
slug: "support-agent-as-of"          # the same in every language
lang: "ja"
date: "2027-01-04"
topic: "support-agent-as-of"
source: "en"                         # translations only
index: false                         # true once 10 items in the language pass back-translation in a row (English: true)
publish: false                       # every check passed
checks: {"pass":false,"results":{"banned":"pass",...,"gate":"fail"},"reasons":["gate: ..."]}
back_translation: {"checked":true,"required":true,"pass":true,"score":0.95,"on":"2027-01-04","differences":[]}
published: {"qiita":{"url":"https://qiita.com/...","at":"2027-01-04"}}
---
```

Also per day: `social.json` (the posts and their check results) and `cost.json` (what the writer spent that day).

The own site builds `https://dev-brain.ai-no-te.io/blog/<lang>/<slug>` (path in lower case: `zh-hans`, `pt-br`) from
these files, outside this repository. It must show only items with `publish: true`, mark items with `index: false` as
`noindex`, give each page a self-referencing canonical and hreflang links to every language version, with `x-default`
set to English.

## Channels and caps

Posts per week, per channel and language, counted from the `published` records in the repository over the 7 days to
the run's date; posts in one channel and language are also spaced at least 7/cap days apart (rounded down).

| Channel | Languages and cap | Secrets |
|---|---|---|
| Dev.to | en 2, es 1, pt-BR 1 | `DEVTO_API_KEY` |
| Hashnode | en 2 | `HASHNODE_PAT`, `HASHNODE_PUBLICATION_ID`, and the variable `HASHNODE_ENABLED=1` |
| Qiita | ja 3 | `QIITA_TOKEN` |
| Hatena Blog | ja 2 | `HATENA_ID`, `HATENA_BLOG_ID`, `HATENA_API_KEY` |
| cnblogs | zh-Hans 2 | `CNBLOGS_USER`, `CNBLOGS_TOKEN` |
| Bluesky | en 4, ja 2 | `BSKY_HANDLE`, `BSKY_APP_PASSWORD` (optional `BSKY_SERVICE`) |
| Mastodon | en 3, de 2, fr 1 | `MASTODON_URL`, `MASTODON_TOKEN` |
| X | en 5, ja 3, ko 2 | `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_SECRET` |
| Threads | ja 2, ko 3, es 2, pt-BR 2 | `THREADS_TOKEN` |
| LinkedIn | en 3, de 1, fr 1 | `LINKEDIN_TOKEN`, `LINKEDIN_PERSON_ID` (optional variable `LINKEDIN_VERSION`, YYYYMM) |

A channel is off until its secrets exist. A secret can be set per language by adding the language as a suffix
(`X_ACCESS_TOKEN_JA`, `BSKY_APP_PASSWORD_JA`); the workflow passes the `_JA` variants for Bluesky and X and the `_KO`
variants for X. Article channels post the article with the disclosure first and a link to the own-site page; Dev.to
also sets `canonical_url` to it. cnblogs posts carry the Chinese AI label.

**Never twice.**
- Every run checks out the branch's latest commit (a re-run too), and runs one at a time.
- Before posting, the run reads the record (`published` in the item).
- Where the API can list the account's own posts (Dev.to, Hashnode, Qiita, Hatena, cnblogs, Bluesky, Mastodon,
  Threads), it reads that list once per run, and a post already there (matched by title, or by the exact link
  `<page>?ref=<channel>`) is recorded instead of posted again. Each run also reads back, from those lists, any post of
  the last 6 days whose record was lost, so the caps stay right.
- X and LinkedIn cannot be listed without extra cost or permission. They post only under a marker committed first
  (`published.x = {"pending": true, "at": ..., "run": ...}`); the post replaces it with the URL. A marker left by
  another run (its URL commit failed) blocks the post: check the account by hand, then set `url` (keep `at`) or delete
  the marker. Markers count toward the cap.
- Mastodon posts also carry an `Idempotency-Key`.
- Nothing is written or posted when the run cannot commit.

The Dev.to cap counts only these daily posts; the weekly queue (below) posts to the same account on Tuesdays.

## Cost

The writer is called about 23 times a day at first (1 article, 7 translations, 7 back-translations and 7 scores, and
one call of social posts per language whose gate passed), and about 10 to 16 once spot checks start. Measured request
sizes put a day at about 60,000 input and 30,000 output tokens at first, and about 40,000 and 20,000 later. At the
writing service's current list prices that is about US$0.10 to US$0.15 a day in 2026 and about US$0.20 to US$0.30 a day
from 2027-01-01, when those prices double (about US$3 to US$9 a month), plus any thinking tokens. The code estimates
high (input tokens as half the bytes; output at each call's cap plus 4,096 thinking tokens; prices per writer id from
`PRICE_TABLE` in `scripts/daily/config.mjs`, at the 2027 list prices) and stops before a call that could pass
**US$1.00 for the day**. `cost.json` keeps the day's total and is committed even after a failed write, so a rerun
cannot pass it either. A writer id with no price in the table needs `DAILY_PRICE_IN_PER_M` and `DAILY_PRICE_OUT_PER_M`
(US$ per million tokens) or the run will not start; an answer from a version with no price, or a call that costs more
than its estimate, stops the day. X costs about US$0.20 per post with a link (about US$9 a month at its cap of 10 a week); Hashnode Pro is US$5 a
month; the other channels are free. The language check stores a few short sentences a week on the live account.

## What the owner does (once)

Secrets go in the repository: Settings > Secrets and variables > Actions. Never paste a token in a chat.

1. **Nothing for the record.** The daily job keeps its articles and its record of posts, caps, spending and the
   language state on the branch `daily-content`, which has no protection, so the workflow's own token pushes it. The
   code stays on `main`. (The weekly queue still uses `CONTENT_PUSH_TOKEN` to write a URL into `main`; see "Letting
   the run commit to main".) A manual run with `dry_run` ticked shows what would go out without committing.
2. **`GEMINI_API_KEY`**: the writing key. Optionally the variables `DAILY_WRITER_MODEL` (the writer's id; the code has
   a default; an id with no price in `config.mjs` also needs the variables `DAILY_PRICE_IN_PER_M` and
   `DAILY_PRICE_OUT_PER_M`) and `DAILY_WRITER_THINKING_LEVEL`.
3. **`AINS_PROD_TEST_KEY`**: a **live** key of a separate test account in the console (not a test key: the sandbox
   stores sentences as given, so the check would prove nothing). Until it exists every language other than English
   stays `pending` and nothing in those languages goes out.
4. Channel tokens, each only if the channel is wanted:
   - **Dev.to**: Settings > Extensions > "Generate API Key" → `DEVTO_API_KEY`. Pick the AI disclosure tier honestly:
     nobody reviews these articles before they go out.
   - **Qiita**: https://qiita.com/settings/applications, a token with `write_qiita` → `QIITA_TOKEN`. Read the community
     guideline once.
   - **Hatena Blog**: create a Hatena ID and one blog, set its editing mode to Markdown, read the terms; the blog's
     advanced settings show the AtomPub API key → `HATENA_ID`, `HATENA_BLOG_ID` (for example `name.hatenablog.com`),
     `HATENA_API_KEY`.
   - **cnblogs**: register, create a blog, open the blog settings and turn on MetaWeblog access; its token →
     `CNBLOGS_TOKEN`, the user name → `CNBLOGS_USER`. Read the posting rules.
   - **Bluesky**: create the account, mark it as a bot in the profile, Settings > App Passwords → `BSKY_APP_PASSWORD`
     (never the main password), the handle → `BSKY_HANDLE`.
   - **Mastodon**: pick an instance that allows bots and read its rules; flag the account as a bot; Preferences >
     Development > New application with `write:statuses` (the run also reads the account's own statuses: add
     `read:statuses` and `read:accounts`) → `MASTODON_TOKEN`, the instance URL → `MASTODON_URL`.
   - **X**: the developer console, buy credits (pay per use), create an app with read and write user access, and make
     the account's access token and secret (OAuth 1.0a) → `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`,
     `X_ACCESS_SECRET`. Turn on the Automated label. Separate accounts per language take the `_JA` / `_KO` suffix.
   - **Threads**: a Meta developer app with the Threads use case, `threads_basic` and `threads_content_publish`, a
     long-lived user token → `THREADS_TOKEN`. Long-lived tokens expire after
     60 days unless refreshed: renew it before then.
   - **LinkedIn**: a developer app with the product that grants `w_member_social`, OAuth once as the member → the token
     → `LINKEDIN_TOKEN`, the member id (the `sub` field of the OpenID userinfo answer; needs the `openid` scope) →
     `LINKEDIN_PERSON_ID`. Member tokens
     last 60 days: renew before then.
   - **Hashnode** (needs Pro, US$5 a month; the owner decides): Account Settings > Developer > token → `HASHNODE_PAT`,
     the publication id → `HASHNODE_PUBLICATION_ID`, and the repository variable `HASHNODE_ENABLED=1`. Make one test
     post by hand first: the canonical field name was read in third-party code only.
   - **Juejin, CSDN, Velog**: accounts only; a person pastes from `content/paste-pack/` once a week.
5. **The own site**: the site's daily build (outside this repository) reads `content/daily/`; approving it is separate.

Rules each channel was checked against, with sources: the channel research of 2026-12-10 (owner's notes).

## Commands

```bash
node --test "scripts/daily/*.test.mjs"                     # offline tests: a fake writer, no network, no key
DRY_RUN=1 node scripts/daily/write.mjs                     # what today's run would write; calls and changes nothing
DRY_RUN=1 node scripts/daily/publish.mjs                   # what would be posted today; calls and changes nothing
node scripts/daily/check.mjs 2027-01-04                    # re-check a day against the current language state
CONTENT_DIR=/tmp/x DAILY_WRITER=fake node scripts/daily/write.mjs   # a full offline day with placeholder text
node scripts/daily/refresh-facts.mjs <console-dir>         # refresh content/facts from the console's verified files
```

From the Actions tab, "Daily articles" > Run workflow runs a dry run by default; untick `dry_run` to run for real.
Choose `language-check` to run the language check now.

# Weekly articles

One use-case article a week goes out on Dev.to from `content/queue/`, with no one writing it that week.

## How it works

- `content/queue/YYYY-MM-DD-<slug>.md`: one article per file. The date in the name is its `publish_on`.
- `.github/workflows/content-queue.yml` runs every Tuesday at 00:00 UTC. It publishes the oldest article whose
  `publish_on` is today or earlier and that has no `published_url`, then commits the Dev.to URL back into the file.
  One article per run.
- It never posts the same article twice. An article with a `published_url` is skipped. Before posting, the run also
  reads the account's own Dev.to articles: if one already has the same title (a run that posted but could not commit),
  it records that URL instead of posting again. If an unpublished draft has the same title, the run stops and posts
  nothing.
- It calls the Dev.to API the way `scripts/release-content.mjs` does (`POST https://dev.to/api/articles`, header
  `api-key`), with the same `DEVTO_API_KEY` repository secret.
- An article that breaks the rules below is never posted: the run fails instead.
- If the URL cannot be committed, nothing is lost: the next run finds the article on Dev.to, records it, and posts the
  next due one. At most one new article per run.

## Letting the run commit to main

`main` requires status checks (mcp, ts, python, go, rust). GitHub refuses a direct push of a commit that has not passed
them, so the workflow's own token cannot commit the URL. Admins may bypass the checks (they are not enforced for
admins), so the run commits with a token of a repository admin when one is set:

1. On GitHub, Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token, as a
   repository admin. Repository access: only `union-mate/ains-brain-sdk`. Permissions: Contents, read and write.
2. In the repository, Settings > Secrets and variables > Actions > New repository secret: name `CONTENT_PUSH_TOKEN`,
   value the token.

Without it, articles still go out once a week and the run passes: what was published is recorded on the data branch
(`daily-content`, `content/weekly_published.json`), and an article named there is never posted again. Only the
`published_url` line in the article file on `main` stays unwritten.

## Front matter

```yaml
---
title: "Your support agent still ships to the old address"
tags: ai, agents, memory, typescript   # 1 to 4 Dev.to tags: lowercase letters and digits
canonical_url: ""                      # empty: Dev.to is the original
publish_on: 2026-12-15                 # same date as the file name
---
```

The run adds `published_url` and `devto_id` after publishing. Set `canonical_url` only when the same text was
published first somewhere else; pointing it at a page with different text tells search engines to skip the article.

## Rules (checked by `node scripts/content-queue.mjs check`)

- 600 words of prose at least, 900 words with code at most.
- A code sample that uses the published packages (`ains-brain`, `ains-brain-ai-sdk`, `crewai-ains-brain`), with call
  shapes copied from the repository's own examples and READMEs. Never a field they do not show.
- The link `https://dev-brain.ai-no-te.io/?ref=devto-<slug>`.
- No names of other products, suppliers or engines, no test scores, no claim that languages other than English work,
  no invented customers or numbers, and never the words in `BANNED` (`scripts/content-queue.mjs`).

## Commands

```bash
node --test scripts/content-queue.test.mjs              # offline tests, no key, no network
node scripts/content-queue.mjs check                    # every queued article against the rules
DRY_RUN=1 node scripts/content-queue.mjs publish        # what would be posted today; posts and changes nothing
TODAY=2026-12-15 DRY_RUN=1 node scripts/content-queue.mjs publish
```

From the Actions tab, "Weekly article (Dev.to)" > Run workflow runs a dry run by default; untick `dry_run` to publish
the next due article now.

## Adding articles

Add a file `content/queue/<date>-<slug>.md` dated after the last one, run `check`, and merge it to `main`. The queue
holds the first six, one a week from 2026-12-15:

| publish_on | slug | package in the sample |
|---|---|---|
| 2026-12-15 | support-agent | `ains-brain` (TypeScript) |
| 2026-12-22 | ai-tutor | `ains-brain` (Python) |
| 2026-12-29 | ai-companion | `ains-brain-ai-sdk` |
| 2027-01-05 | sales-call-notes | `crewai-ains-brain` |
| 2027-01-12 | game-npc-memory | `ains-brain` (TypeScript) |
| 2027-01-19 | booking-assistant | `ains-brain` (Python) |

When the queue runs dry, the weekly run finds nothing due and does nothing.

## Zenn (later)

Zenn publishes from a GitHub repository linked to a Zenn account. What its docs say (read 2026-12-10):

- Link the repository once from the Zenn dashboard, "Deploy from GitHub" (`https://zenn.dev/dashboard/deploys`), and
  allow Zenn's GitHub app on that one repository. At most two repositories can be linked. The branch Zenn deploys
  from can be chosen in the repository settings tab. Source: https://zenn.dev/zenn/articles/connect-to-github
- Every push to that branch deploys; a merged pull request does too. A commit message with `[skip ci]` or
  `[ci skip]` does not deploy. Deleting a file does not delete the article on Zenn: delete it in the dashboard as
  well. Source: https://zenn.dev/zenn/articles/connect-to-github
- Articles are `articles/<slug>.md` at the root of the repository (a subfolder does not deploy). The slug is 12 to 50
  characters of `a-z`, `0-9`, `-` and `_`. Front matter: `title`, `emoji`, `type` (`"tech"` or `"idea"`), `topics`,
  `published` (`false` keeps a draft), and optionally `published_at` (`YYYY-MM-DD hh:mm`, Japan time) to schedule an
  article. Source: https://zenn.dev/zenn/articles/zenn-cli-guide
- The docs name no canonical URL field.

Because Zenn needs `articles/` at the root, use a separate repository rather than this SDK repository.

### Setting it up (the owner, once)

1. Create a repository for Zenn, for example `union-mate/ains-brain-zenn` (empty is fine).
2. On Zenn, open https://zenn.dev/dashboard/deploys, choose to link a repository, pick "Only select repositories",
   select that repository, and approve. Choose the branch Zenn deploys from (`main`).
3. Make a Zenn copy of a queued article and push it:

   ```bash
   node scripts/content-queue.mjs zenn content/queue/2026-12-15-support-agent.md ../ains-brain-zenn
   # writes ../ains-brain-zenn/articles/ains-brain-support-agent.md with published: false and ?ref=zenn-<slug>
   ```

   A copy starts as a draft (`published: false`). Read it on Zenn, then set `published: true` (or add `published_at`)
   and push to publish. Zenn's readers mostly read Japanese: a translated article belongs in that repository, written
   for it, when there is one.
