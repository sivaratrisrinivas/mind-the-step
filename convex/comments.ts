// PRIVATE comment storage. Every function here is internal: nothing in this
// file can be called from a browser, and none of it is ever sent to one.
import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";

const MAX_PAGES_PER_RECIPE = 5; // the limit Natasha's Kitchen agreed to

export const ensureRecipe = internalMutation({
  args: { slug: v.string(), title: v.string(), sourceUrl: v.string() },
  returns: v.id("recipes"),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("recipes")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();
    if (existing) return existing._id;
    return await ctx.db.insert("recipes", args);
  },
});

export const savedPages = internalQuery({
  args: { recipeId: v.id("recipes") },
  returns: v.array(v.number()),
  handler: async (ctx, { recipeId }) => {
    const rows = await ctx.db
      .query("commentPages")
      .withIndex("by_recipe_and_page", (q) => q.eq("recipeId", recipeId))
      .take(MAX_PAGES_PER_RECIPE + 1);
    return rows.map((r) => r.page);
  },
});

export const savePage = internalMutation({
  args: {
    recipeId: v.id("recipes"),
    page: v.number(),
    comments: v.array(
      v.object({
        siteCommentId: v.number(),
        sourceUrl: v.string(),
        text: v.string(),
        postedOn: v.string(),
      }),
    ),
  },
  returns: v.object({
    inserted: v.number(),
    duplicates: v.number(),
    pageAlreadySaved: v.boolean(),
  }),
  handler: async (ctx, { recipeId, page, comments }) => {
    const pageRow = await ctx.db
      .query("commentPages")
      .withIndex("by_recipe_and_page", (q) =>
        q.eq("recipeId", recipeId).eq("page", page),
      )
      .unique();
    if (pageRow) {
      return { inserted: 0, duplicates: 0, pageAlreadySaved: true };
    }
    const pageCount = (
      await ctx.db
        .query("commentPages")
        .withIndex("by_recipe_and_page", (q) => q.eq("recipeId", recipeId))
        .take(MAX_PAGES_PER_RECIPE)
    ).length;
    if (pageCount >= MAX_PAGES_PER_RECIPE) {
      throw new Error(
        `Refusing: this recipe already has ${MAX_PAGES_PER_RECIPE} comment pages saved.`,
      );
    }

    let inserted = 0;
    let duplicates = 0;
    for (const c of comments) {
      const dup = await ctx.db
        .query("comments")
        .withIndex("by_recipe_and_siteCommentId", (q) =>
          q.eq("recipeId", recipeId).eq("siteCommentId", c.siteCommentId),
        )
        .unique();
      if (dup) {
        duplicates++;
        continue;
      }
      await ctx.db.insert("comments", { recipeId, ...c });
      inserted++;
    }
    await ctx.db.insert("commentPages", {
      recipeId,
      page,
      commentsSaved: inserted,
      readOn: new Date().toISOString(),
    });
    return { inserted, duplicates, pageAlreadySaved: false };
  },
});

// Counts only. Never returns comment text.
export const stats = internalQuery({
  args: { slug: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      total: v.number(),
      byYear: v.record(v.string(), v.number()),
      pages: v.array(v.object({ page: v.number(), commentsSaved: v.number() })),
      duplicateIds: v.number(),
      roughBadResult: v.number(),
    }),
  ),
  handler: async (ctx, { slug }) => {
    const recipe = await ctx.db
      .query("recipes")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!recipe) return null;
    const rows = await ctx.db
      .query("comments")
      .withIndex("by_recipe_and_siteCommentId", (q) =>
        q.eq("recipeId", recipe._id),
      )
      .take(2000);
    const byYear: Record<string, number> = {};
    const ids = new Set<number>();
    let roughBadResult = 0;
    for (const r of rows) {
      const year = r.postedOn.slice(0, 4);
      byYear[year] = (byYear[year] ?? 0) + 1;
      ids.add(r.siteCommentId);
      if (BAD_RESULT.test(r.text)) roughBadResult++;
    }
    const pages = await ctx.db
      .query("commentPages")
      .withIndex("by_recipe_and_page", (q) => q.eq("recipeId", recipe._id))
      .take(MAX_PAGES_PER_RECIPE + 1);
    return {
      total: rows.length,
      byYear,
      pages: pages.map((p) => ({ page: p.page, commentsSaved: p.commentsSaved })),
      duplicateIds: rows.length - ids.size,
      roughBadResult,
    };
  },
});

// A rough keyword screen for "describes a bad result". Not a label: Step 3
// sorts comments properly, after Srinivas labels 30 by hand.
const BAD_RESULT =
  /\b(runny|soupy|watery|soggy|mushy|curdl\w*|grainy|lumpy|separated|deflated|collapsed|fell apart|disaster|ruined|didn'?t (set|work|turn out|firm)|did not (set|work|turn out|firm)|never set|wouldn'?t set|too (wet|runny|liquid)|failed|went wrong|disappoint\w*)\b/i;

// For the spot check only: a few random comments with their links, read by a
// local script that compares them with the live page. Internal, never public.
export const randomSample = internalQuery({
  args: { slug: v.string(), count: v.number(), seed: v.number() },
  returns: v.array(
    v.object({ sourceUrl: v.string(), text: v.string(), postedOn: v.string() }),
  ),
  handler: async (ctx, { slug, count, seed }) => {
    const recipe = await ctx.db
      .query("recipes")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!recipe) return [];
    const rows = await ctx.db
      .query("comments")
      .withIndex("by_recipe_and_siteCommentId", (q) =>
        q.eq("recipeId", recipe._id),
      )
      .take(2000);
    // Deterministic shuffle from the given seed (queries cannot use Math.random).
    let s = seed >>> 0 || 1;
    const rand = () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
    const picked = [...rows];
    for (let i = picked.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [picked[i], picked[j]] = [picked[j], picked[i]];
    }
    return picked
      .slice(0, Math.min(count, 10))
      .map((r) => ({ sourceUrl: r.sourceUrl, text: r.text, postedOn: r.postedOn }));
  },
});
