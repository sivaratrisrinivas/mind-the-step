// PRIVATE sorting labels. Every function here is internal: nothing can be
// called from a browser, and nothing here is ever sent to one.
import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

const STEP_LABELS: Record<string, string[]> = {
  "raspberry-macarons": ["C1", "C2", "C3", "C4", "C5", "C6", "F1", "F2", "F3"],
  "cream-puffs": ["P1", "P2", "P3", "P4", "P5", "P6", "F1", "F2"],
  pavlova: ["S1", "S2", "S3", "S4", "S5", "S6"],
};

async function recipeBySlug(ctx: QueryCtx, slug: string) {
  const recipe = await ctx.db
    .query("recipes")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique();
  if (!recipe) throw new Error(`No recipe "${slug}".`);
  return recipe;
}

export const saveAiLabels = internalMutation({
  args: {
    slug: v.string(),
    run: v.number(),
    items: v.array(
      v.object({
        commentId: v.id("comments"),
        labels: v.array(v.string()),
        reason: v.optional(v.string()),
      }),
    ),
  },
  returns: v.object({ saved: v.number(), replaced: v.number() }),
  handler: async (ctx, { slug, run, items }) => {
    const steps = STEP_LABELS[slug];
    if (!steps) throw new Error(`No step labels for "${slug}".`);
    // 1 = first sort, 2 = second sort, 3 = final answer.
    if (run !== 1 && run !== 2 && run !== 3) throw new Error("run must be 1, 2 or 3.");
    const recipe = await recipeBySlug(ctx, slug);
    let saved = 0;
    let replaced = 0;
    for (const { commentId, labels, reason } of items) {
      const comment = await ctx.db.get("comments", commentId);
      if (!comment || comment.recipeId !== recipe._id) {
        throw new Error(`Comment ${commentId} is not a ${slug} comment.`);
      }
      const unique = [...new Set(labels)];
      if (unique.length === 0) throw new Error(`No label for ${commentId}.`);
      for (const l of unique) {
        if (l !== "unclear" && l !== "no problem" && !steps.includes(l)) {
          throw new Error(`Unknown label "${l}" for ${commentId}.`);
        }
      }
      if (unique.includes("no problem") && unique.length > 1) {
        throw new Error(`"no problem" cannot be combined (${commentId}).`);
      }
      const existing = await ctx.db
        .query("aiLabels")
        .withIndex("by_comment_and_run", (q) =>
          q.eq("commentId", commentId).eq("run", run),
        )
        .unique();
      if (existing) {
        await ctx.db.patch("aiLabels", existing._id, { labels: unique, reason });
        replaced++;
      } else {
        await ctx.db.insert("aiLabels", {
          recipeId: recipe._id,
          commentId,
          run,
          labels: unique,
          reason,
        });
        saved++;
      }
    }
    return { saved, replaced };
  },
});

// Coverage only: how many comments have a label. No labels or totals by kind.
export const labelCoverage = internalQuery({
  args: { slug: v.string(), run: v.number() },
  returns: v.object({ comments: v.number(), labelled: v.number() }),
  handler: async (ctx, { slug, run }) => {
    const recipe = await recipeBySlug(ctx, slug);
    const comments = await ctx.db
      .query("comments")
      .withIndex("by_recipe_and_siteCommentId", (q) =>
        q.eq("recipeId", recipe._id),
      )
      .take(2000);
    const labels = await ctx.db
      .query("aiLabels")
      .withIndex("by_recipe_and_run", (q) =>
        q.eq("recipeId", recipe._id).eq("run", run),
      )
      .take(2000);
    return { comments: comments.length, labelled: labels.length };
  },
});

// Picks 15 comments the AI marked as a problem (a step or "unclear") and 15
// it marked "no problem", at random, shuffled together. Returns the comments
// WITHOUT their AI labels, for the local labelling page only.
export const pickLabelSet = internalQuery({
  args: {
    slug: v.string(),
    run: v.number(),
    seed: v.number(),
    exclude: v.array(v.id("comments")),
  },
  returns: v.array(
    v.object({
      commentId: v.id("comments"),
      text: v.string(),
      sourceUrl: v.string(),
      postedOn: v.string(),
    }),
  ),
  handler: async (ctx, { slug, run, seed, exclude }) => {
    const recipe = await recipeBySlug(ctx, slug);
    const rows = await ctx.db
      .query("aiLabels")
      .withIndex("by_recipe_and_run", (q) =>
        q.eq("recipeId", recipe._id).eq("run", run),
      )
      .take(2000);
    const skip = new Set<string>(exclude);
    let s = seed >>> 0 || 1;
    const rand = () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
    const shuffle = <T>(a: T[]) => {
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    const pool = rows.filter((r) => !skip.has(r.commentId));
    const problems = shuffle(
      pool.filter((r) => !(r.labels.length === 1 && r.labels[0] === "no problem")),
    ).slice(0, 15);
    const fine = shuffle(
      pool.filter((r) => r.labels.length === 1 && r.labels[0] === "no problem"),
    ).slice(0, 15);
    const picked = shuffle([...problems, ...fine]);
    const out = [];
    for (const r of picked) {
      const c = await ctx.db.get("comments", r.commentId);
      if (c) {
        out.push({
          commentId: c._id,
          text: c.text,
          sourceUrl: c.sourceUrl,
          postedOn: c.postedOn,
        });
      }
    }
    return out;
  },
});

const sameLabels = (a: string[], b: string[]) =>
  a.length === b.length && [...a].sort().join("|") === [...b].sort().join("|");
const isProblem = (l: string[]) => !(l.length === 1 && l[0] === "no problem");

async function runRows(ctx: QueryCtx, recipeId: Id<"recipes">, run: number) {
  const rows = await ctx.db
    .query("aiLabels")
    .withIndex("by_recipe_and_run", (q) =>
      q.eq("recipeId", recipeId).eq("run", run),
    )
    .take(2000);
  return new Map(rows.map((r) => [r.commentId as string, r]));
}

// Agreement between two AI sorts: counts only, no labels or text.
export const compareRuns = internalQuery({
  args: { slug: v.string() },
  returns: v.object({
    comments: v.number(),
    match: v.number(),
    eitherProblem: v.number(),
    matchAmongEitherProblem: v.number(),
  }),
  handler: async (ctx, { slug }) => {
    const recipe = await recipeBySlug(ctx, slug);
    const a = await runRows(ctx, recipe._id, 1);
    const b = await runRows(ctx, recipe._id, 2);
    let comments = 0, match = 0, eitherProblem = 0, matchAmongEitherProblem = 0;
    for (const [id, ra] of a) {
      const rb = b.get(id);
      if (!rb) throw new Error(`Comment ${id} is missing from the second sort.`);
      comments++;
      const same = sameLabels(ra.labels, rb.labels);
      if (same) match++;
      if (isProblem(ra.labels) || isProblem(rb.labels)) {
        eitherProblem++;
        if (same) matchAmongEitherProblem++;
      }
    }
    return { comments, match, eitherProblem, matchAmongEitherProblem };
  },
});

// Copies every answer the two sorts agree on into the final run (3), with the
// second sort's reason. Returns counts only.
export const finalizeAgreed = internalMutation({
  args: { slug: v.string() },
  returns: v.object({ agreed: v.number(), disagreed: v.number() }),
  handler: async (ctx, { slug }) => {
    const recipe = await recipeBySlug(ctx, slug);
    const a = await runRows(ctx, recipe._id, 1);
    const b = await runRows(ctx, recipe._id, 2);
    const final = await runRows(ctx, recipe._id, 3);
    let agreed = 0, disagreed = 0;
    for (const [id, ra] of a) {
      const rb = b.get(id);
      if (!rb || !sameLabels(ra.labels, rb.labels)) {
        disagreed++;
        continue;
      }
      agreed++;
      const existing = final.get(id);
      const doc = { labels: rb.labels, reason: rb.reason };
      if (existing) await ctx.db.patch("aiLabels", existing._id, doc);
      else
        await ctx.db.insert("aiLabels", {
          recipeId: recipe._id,
          commentId: ra.commentId,
          run: 3,
          ...doc,
        });
    }
    return { agreed, disagreed };
  },
});

// For the blind tie-break: each disagreement with its two answers in a random
// order, never saying which sort gave which.
export const disagreementsBlind = internalQuery({
  args: { slug: v.string(), seed: v.number() },
  returns: v.array(
    v.object({
      commentId: v.id("comments"),
      text: v.string(),
      answerX: v.array(v.string()),
      answerY: v.array(v.string()),
    }),
  ),
  handler: async (ctx, { slug, seed }) => {
    const recipe = await recipeBySlug(ctx, slug);
    const a = await runRows(ctx, recipe._id, 1);
    const b = await runRows(ctx, recipe._id, 2);
    let s = seed >>> 0 || 1;
    const rand = () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
    const out = [];
    for (const [id, ra] of a) {
      const rb = b.get(id);
      if (!rb || sameLabels(ra.labels, rb.labels)) continue;
      const c = await ctx.db.get("comments", ra.commentId);
      if (!c) continue;
      const flip = rand() < 0.5;
      out.push({
        commentId: c._id,
        text: c.text,
        answerX: flip ? rb.labels : ra.labels,
        answerY: flip ? ra.labels : rb.labels,
      });
    }
    return out;
  },
});

// Unchecked (provisional) mentions per label in the final run. Counts only.
export const finalCounts = internalQuery({
  args: { slug: v.string() },
  returns: v.object({
    comments: v.number(),
    problemComments: v.number(),
    byLabel: v.record(v.string(), v.number()),
  }),
  handler: async (ctx, { slug }) => {
    const recipe = await recipeBySlug(ctx, slug);
    const final = await runRows(ctx, recipe._id, 3);
    const byLabel: Record<string, number> = {};
    let problemComments = 0;
    for (const r of final.values()) {
      if (isProblem(r.labels)) problemComments++;
      for (const l of r.labels) byLabel[l] = (byLabel[l] ?? 0) + 1;
    }
    return { comments: final.size, problemComments, byLabel };
  },
});

// For the local check page only: every final answer that is a step or
// "unclear", with its comment and reason.
export const checkList = internalQuery({
  args: { slug: v.string() },
  returns: v.array(
    v.object({
      commentId: v.id("comments"),
      text: v.string(),
      sourceUrl: v.string(),
      postedOn: v.string(),
      labels: v.array(v.string()),
      reason: v.string(),
    }),
  ),
  handler: async (ctx, { slug }) => {
    const recipe = await recipeBySlug(ctx, slug);
    const final = await runRows(ctx, recipe._id, 3);
    const out = [];
    for (const r of final.values()) {
      if (!isProblem(r.labels)) continue;
      const c = await ctx.db.get("comments", r.commentId);
      if (!c) continue;
      out.push({
        commentId: c._id,
        text: c.text,
        sourceUrl: c.sourceUrl,
        postedOn: c.postedOn,
        labels: r.labels,
        reason: r.reason ?? "",
      });
    }
    return out.sort((x, y) => x.postedOn.localeCompare(y.postedOn));
  },
});
