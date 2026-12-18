// Product profiles for the daily article pipeline.
// AINS Brain is the default (omitted `product` front matter means "brain").
// Project Mate rotates with Brain under the same channel keys and shared weekly caps.
// PaidAPI is held until paidapi.dev has its own public blog/landing site: adding it later
// only needs a profile entry here plus content/products/paidapi/{facts,topics.json}.
import { join } from "node:path";
import { LANGS, SITE } from "./config.mjs";

export const DEFAULT_PRODUCT = "brain";

export const PRODUCTS = {
  brain: {
    id: "brain",
    name: "AINS Brain",
    tagline: "a memory API for AI agents: it stores dated facts about each end user of an app",
    langs: LANGS,
    codeMode: "ts-sdk",
    requireLanguageGate: true,
    forbidAIWord: false,
    allowEnglishInvite: false,
    factsDir: (repo) => join(repo, "content", "facts"),
    topicsFile: (repo) => join(repo, "content", "topics.json"),
    ctaUrl: (slug) => `${SITE}/?ref=blog-${slug}`,
    tags: {
      devto: ["ai", "agents", "memory", "typescript"],
      qiita: ["TypeScript", "AI", "AIエージェント"],
      hatena: ["AI"],
    },
  },
  "project-mate": {
    id: "project-mate",
    name: "Project Mate",
    tagline: "a shared work list and board API where coding agents and teammates work from the same boards",
    langs: ["en", "ja"],
    codeMode: "rest-http",
    apiBase: "https://projects.ai-no-te.io",
    requireLanguageGate: false,
    forbidAIWord: true,
    allowEnglishInvite: true,
    factsDir: (repo) => join(repo, "content", "products", "project-mate", "facts"),
    topicsFile: (repo) => join(repo, "content", "products", "project-mate", "topics.json"),
    ctaUrl: (slug) => `${SITE}/?product=project-mate&ref=blog-${slug}`,
    tags: {
      devto: ["agents", "productivity", "api", "kanban"],
      qiita: ["API", "タスク管理", "MCP", "開発効率化"],
      hatena: ["API"],
    },
  },
};

export const PRODUCT_IDS = Object.keys(PRODUCTS);

export function productOf(id) {
  const key = id || DEFAULT_PRODUCT;
  const p = Object.hasOwn(PRODUCTS, key) ? PRODUCTS[key] : null;
  if (!p) throw new Error(`unknown product: ${key} (known: ${PRODUCT_IDS.join(", ")})`);
  return p;
}

/** Product scheduled for a YYYY-MM-DD UTC date (or overridden by env.DAILY_PRODUCT).
 *  Rotation uses a 5-day UTC epoch cycle (B, PM, B, PM, B: mod 1 or 3 -> project-mate; 40% Project Mate, 60% Brain).
 *  Period 5 is coprime to 7, 2 and 3 so 7-day rolling channel caps (cap 2 gap 3, cap 3 gap 2) never phase-lock to one
 *  product. DAILY_PRODUCT="brain" | "project-mate" overrides the rotation; "" or "auto" uses the schedule. */
export function productForDate(date, env = {}) {
  const override = String(env?.DAILY_PRODUCT ?? "").trim();
  if (override && override !== "auto") return productOf(override);
  const dayNum = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000);
  const mod = ((dayNum % 5) + 5) % 5;
  return mod === 1 || mod === 3 ? PRODUCTS["project-mate"] : PRODUCTS.brain;
}
