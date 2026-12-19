"use node";
// PRIVATE import of reader comments through Firecrawl. Internal only: run it
// from the CLI or dashboard. It never logs or returns comment text.
import { v } from "convex/values";
import { parse } from "node-html-parser";
import { internalAction, env } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

// Only recipes checked against the site's terms and robots.txt.
const RECIPES = {
  tiramisu: {
    slug: "tiramisu",
    title: "Tiramisu",
    sourceUrl: "https://natashaskitchen.com/tiramisu-recipe/",
    lastCommentPage: 26,
  },
  "raspberry-macarons": {
    slug: "raspberry-macarons",
    title: "Raspberry Macarons",
    sourceUrl: "https://natashaskitchen.com/raspberry-macarons-recipe-video-tutorial/",
    lastCommentPage: 14,
  },
  // Approved 19 December 2026. The last page is not known until comment
  // page 1 is read; 60 is only an upper guard. The 5-page cap still holds.
  "cream-puffs": {
    slug: "cream-puffs",
    title: "Cream Puffs",
    sourceUrl: "https://natashaskitchen.com/cream-puffs-recipe/",
    lastCommentPage: 60,
  },
  pavlova: {
    slug: "pavlova",
    title: "Pavlova",
    sourceUrl: "https://natashaskitchen.com/pavlova-recipe/",
    lastCommentPage: 60,
  },
} as const;
type RecipeKey = keyof typeof RECIPES;

const FIRECRAWL = "https://api.firecrawl.dev/v2";
const WAIT_BETWEEN_PAGES_MS = 12_000; // at least 10 seconds, as agreed
const RETRY_WAIT_MS = 20_000;
const MAX_RETRIES = 2;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const pageUrl = (recipe: RecipeKey, page: number) =>
  `${RECIPES[recipe].sourceUrl}comment-page-${page}/`;

// The highest comment page this page links to, for picking pages spread
// across old and new. Reads links only, never comment text.
function highestPageLinked(html: string, recipe: RecipeKey) {
  const base = RECIPES[recipe].sourceUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let max = 0;
  for (const m of html.matchAll(new RegExp(`${base}comment-page-(\\d+)`, "g"))) {
    max = Math.max(max, Number(m[1]));
  }
  return max || undefined;
}

type ParsedComment = {
  siteCommentId: number;
  sourceUrl: string;
  text: string;
  postedOn: string;
};

function parseComments(html: string, url: string) {
  const root = parse(html);
  const list = root.querySelector(".commentlist");
  if (!list) return null;
  const articles = list.querySelectorAll("article.comdiv");
  const comments: ParsedComment[] = [];
  let teamReplies = 0;
  let missingDate = 0;
  let missingId = 0;
  let emptyText = 0;
  for (const a of articles) {
    // Registered accounts ("byuser") are the site's own team. Leave them out.
    if (a.classList.contains("byuser")) {
      teamReplies++;
      continue;
    }
    const idMatch = /^comment-(\d+)$/.exec(a.id);
    if (!idMatch) {
      missingId++;
      continue;
    }
    const postedOn = a.querySelector("time.comdate")?.getAttribute("datetime");
    if (!postedOn || Number.isNaN(Date.parse(postedOn))) {
      missingDate++;
      continue;
    }
    const content = a.querySelector(".comcontent");
    const paragraphs = content ? content.querySelectorAll("p") : [];
    const blocks = (paragraphs.length ? paragraphs : content ? [content] : [])
      .map((p) =>
        parse(p.innerHTML.replace(/<br\s*\/?>/gi, "\n"))
          .text.split("\n")
          .map((l) => l.trim())
          .join("\n")
          .trim(),
      )
      .filter(Boolean);
    const text = blocks.join("\n\n");
    if (!text) {
      emptyText++;
      continue;
    }
    comments.push({
      siteCommentId: Number(idMatch[1]),
      sourceUrl: `${url}#comment-${idMatch[1]}`,
      text,
      postedOn,
    });
  }
  return {
    articles: articles.length,
    teamReplies,
    missingDate,
    missingId,
    emptyText,
    comments,
  };
}

type Fetched =
  | { kind: "ok"; html: string; attempts: number }
  | { kind: "blocked"; reason: string; attempts: number }
  | { kind: "failed"; reason: string; attempts: number };

async function fetchPage(apiKey: string, url: string): Promise<Fetched> {
  let lastReason = "";
  for (let attempt = 1; attempt <= 1 + MAX_RETRIES; attempt++) {
    if (attempt > 1) await sleep(RETRY_WAIT_MS);
    let res: Response;
    try {
      res = await fetch(`${FIRECRAWL}/scrape`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          url,
          formats: ["rawHtml"],
          onlyMainContent: false,
          // "basic" only: the default "auto" retries through anti-bot
          // proxies, which would be working around a block.
          proxy: "basic",
          maxAge: 0,
          storeInCache: false,
          timeout: 60_000,
        }),
        signal: AbortSignal.timeout(90_000),
      });
    } catch (e) {
      lastReason = `network error: ${(e as Error).name}`;
      continue;
    }
    if (res.status === 401 || res.status === 402) {
      return { kind: "failed", reason: `Firecrawl HTTP ${res.status}`, attempts: attempt };
    }
    if (!res.ok) {
      lastReason = `Firecrawl HTTP ${res.status}`;
      continue;
    }
    const body = (await res.json()) as {
      success?: boolean;
      data?: { rawHtml?: string; metadata?: { statusCode?: number } };
    };
    const status = body.data?.metadata?.statusCode;
    if (status === 401 || status === 403 || status === 429 || status === 451) {
      // The site said no. Stop; never retry or work around it.
      return { kind: "blocked", reason: `site returned ${status}`, attempts: attempt };
    }
    if (status !== undefined && status >= 500) {
      lastReason = `site returned ${status}`;
      continue;
    }
    const html = body.data?.rawHtml;
    if (!body.success || !html) {
      lastReason = "no page content";
      continue;
    }
    return { kind: "ok", html, attempts: attempt };
  }
  return { kind: "failed", reason: lastReason, attempts: 1 + MAX_RETRIES };
}

async function remainingCredits(apiKey: string): Promise<number | null> {
  try {
    const res = await fetch(`${FIRECRAWL}/team/credit-usage`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: { remainingCredits?: number } };
    return body.data?.remainingCredits ?? null;
  } catch {
    return null;
  }
}

const pageResult = v.object({
  page: v.number(),
  outcome: v.union(
    v.literal("saved"),
    v.literal("skipped, already saved"),
    v.literal("blocked"),
    v.literal("failed"),
    v.literal("no comment list found"),
  ),
  attempts: v.number(),
  reason: v.optional(v.string()),
  articlesOnPage: v.optional(v.number()),
  teamRepliesLeftOut: v.optional(v.number()),
  readerComments: v.optional(v.number()),
  missingDate: v.optional(v.number()),
  missingId: v.optional(v.number()),
  emptyText: v.optional(v.number()),
  inserted: v.optional(v.number()),
  duplicates: v.optional(v.number()),
  oldestDate: v.optional(v.string()),
  newestDate: v.optional(v.string()),
  sampleLink: v.optional(v.string()),
  highestPageLinked: v.optional(v.number()),
});

export const importCommentPages = internalAction({
  args: {
    recipe: v.union(
      ...(Object.keys(RECIPES) as RecipeKey[]).map((k) => v.literal(k)),
    ),
    pages: v.array(v.number()),
  },
  returns: v.object({
    results: v.array(pageResult),
    creditsBefore: v.union(v.number(), v.null()),
    creditsAfter: v.union(v.number(), v.null()),
  }),
  handler: async (
    ctx,
    { recipe, pages },
  ): Promise<{
    results: (typeof pageResult.type)[];
    creditsBefore: number | null;
    creditsAfter: number | null;
  }> => {
    if (pages.length === 0 || pages.length > 5) {
      throw new Error("Give between 1 and 5 comment pages.");
    }
    for (const p of pages) {
      const last = RECIPES[recipe].lastCommentPage;
      if (!Number.isInteger(p) || p < 1 || p > last) {
        throw new Error(`Page ${p} is not a comment page of ${recipe} (1 to ${last}).`);
      }
    }
    const apiKey = env.FIRECRAWL_API_KEY;
    if (!apiKey) throw new Error("FIRECRAWL_API_KEY is not set in this deployment.");

    const recipeId: Id<"recipes"> = await ctx.runMutation(internal.comments.ensureRecipe, {
      slug: RECIPES[recipe].slug,
      title: RECIPES[recipe].title,
      sourceUrl: RECIPES[recipe].sourceUrl,
    });
    const savedList: number[] = await ctx.runQuery(internal.comments.savedPages, {
      recipeId,
    });
    const already = new Set<number>(savedList);
    const toFetch: number[] = pages.filter((p) => !already.has(p));
    if (already.size + new Set(toFetch).size > 5) {
      throw new Error("Refusing: that would read more than 5 comment pages for this recipe.");
    }

    const creditsBefore: number | null = toFetch.length ? await remainingCredits(apiKey) : null;
    const results: (typeof pageResult.type)[] = [];
    let fetchedOne = false;
    for (const page of pages) {
      if (already.has(page)) {
        results.push({ page, outcome: "skipped, already saved", attempts: 0 });
        continue;
      }
      if (fetchedOne) await sleep(WAIT_BETWEEN_PAGES_MS);
      fetchedOne = true;
      const url = pageUrl(recipe, page);
      const got = await fetchPage(apiKey, url);
      if (got.kind !== "ok") {
        results.push({ page, outcome: got.kind, attempts: got.attempts, reason: got.reason });
        if (got.kind === "blocked") break; // stop everything on a block
        continue;
      }
      const parsed = parseComments(got.html, url);
      if (!parsed) {
        // Could be a challenge page. Treat it like a block: stop.
        results.push({ page, outcome: "no comment list found", attempts: got.attempts });
        break;
      }
      const saved: { inserted: number; duplicates: number; pageAlreadySaved: boolean } =
        await ctx.runMutation(internal.comments.savePage, {
        recipeId,
        page,
        comments: parsed.comments,
      });
      already.add(page);
      const dates = parsed.comments.map((c) => c.postedOn).sort();
      results.push({
        page,
        outcome: "saved",
        attempts: got.attempts,
        articlesOnPage: parsed.articles,
        teamRepliesLeftOut: parsed.teamReplies,
        readerComments: parsed.comments.length,
        missingDate: parsed.missingDate,
        missingId: parsed.missingId,
        emptyText: parsed.emptyText,
        inserted: saved.inserted,
        duplicates: saved.duplicates,
        oldestDate: dates[0],
        newestDate: dates[dates.length - 1],
        sampleLink: parsed.comments[0]?.sourceUrl,
        highestPageLinked: highestPageLinked(got.html, recipe),
      });
    }
    const creditsAfter: number | null = toFetch.length ? await remainingCredits(apiKey) : null;
    return { results, creditsBefore, creditsAfter };
  },
});
