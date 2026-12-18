// Live taps: "Mine failed here" reports and "Just trying it" test taps.
//
// - One report per browser per step, enforced here on the server.
// - Both kinds of tap are rate limited, per browser and for everyone.
// - Test taps never change the report count.
// - Nothing here is read by recipes:page, so taps never change the red step.
// - No names, emails or other personal details: only a random browser ID.
import { ConvexError, v } from "convex/values";
import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";

export const rateLimiter = new RateLimiter(components.rateLimiter, {
  reportPerBrowser: {
    kind: "token bucket",
    rate: 10,
    period: HOUR,
    capacity: 5,
  },
  reportAll: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 60 },
  testTapPerBrowser: {
    kind: "token bucket",
    rate: 10,
    period: MINUTE,
    capacity: 5,
  },
  testTapAll: {
    kind: "token bucket",
    rate: 120,
    period: MINUTE,
    capacity: 120,
  },
});

const MAX_STEPS = 50;
const MAX_ROWS_PER_CLEAR = 4000;
const BROWSER_ID = /^[A-Za-z0-9-]{16,64}$/;

const tapResult = v.union(
  v.literal("saved"),
  v.literal("alreadyReported"),
  v.literal("rateLimited"),
);

async function stepOrThrow(
  ctx: MutationCtx,
  stepId: Id<"steps">,
  browserId: string,
) {
  if (!BROWSER_ID.test(browserId)) {
    throw new ConvexError({
      code: "BAD_BROWSER_ID",
      message: "Invalid browser ID.",
    });
  }
  const step = await ctx.db.get("steps", stepId);
  if (step === null) {
    throw new ConvexError({ code: "UNKNOWN_STEP", message: "No such step." });
  }
  return step;
}

async function bumpTally(
  ctx: MutationCtx,
  recipeId: Id<"recipes">,
  stepId: Id<"steps">,
  change: { reports?: number; testTaps?: number; lastTestTapAt?: number },
) {
  const tally = await ctx.db
    .query("tallies")
    .withIndex("by_step", (q) => q.eq("stepId", stepId))
    .unique();
  if (tally === null) {
    await ctx.db.insert("tallies", {
      recipeId,
      stepId,
      reports: change.reports ?? 0,
      testTaps: change.testTaps ?? 0,
      lastTestTapAt: change.lastTestTapAt,
    });
    return;
  }
  await ctx.db.patch("tallies", tally._id, {
    reports: tally.reports + (change.reports ?? 0),
    testTaps: tally.testTaps + (change.testTaps ?? 0),
    ...(change.lastTestTapAt !== undefined
      ? { lastTestTapAt: change.lastTestTapAt }
      : {}),
  });
}

// "Mine failed here". The browser has already confirmed "Did you cook this recipe?".
export const report = mutation({
  args: { stepId: v.id("steps"), browserId: v.string() },
  returns: tapResult,
  handler: async (ctx, { stepId, browserId }) => {
    const step = await stepOrThrow(ctx, stepId, browserId);

    const existing = await ctx.db
      .query("reports")
      .withIndex("by_step_and_browser", (q) =>
        q.eq("stepId", stepId).eq("browserId", browserId),
      )
      .first();
    if (existing !== null) return "alreadyReported";

    const mine = await rateLimiter.limit(ctx, "reportPerBrowser", {
      key: browserId,
    });
    if (!mine.ok) return "rateLimited";
    const all = await rateLimiter.limit(ctx, "reportAll");
    if (!all.ok) return "rateLimited";

    await ctx.db.insert("reports", {
      recipeId: step.recipeId,
      stepId,
      browserId,
    });
    await bumpTally(ctx, step.recipeId, stepId, { reports: 1 });
    return "saved";
  },
});

// "Just trying it". Shown live as a test. Never counted as a report.
export const testTap = mutation({
  args: { stepId: v.id("steps"), browserId: v.string() },
  returns: tapResult,
  handler: async (ctx, { stepId, browserId }) => {
    const step = await stepOrThrow(ctx, stepId, browserId);

    const mine = await rateLimiter.limit(ctx, "testTapPerBrowser", {
      key: browserId,
    });
    if (!mine.ok) return "rateLimited";
    const all = await rateLimiter.limit(ctx, "testTapAll");
    if (!all.ok) return "rateLimited";

    const now = Date.now();
    await ctx.db.insert("testTaps", { recipeId: step.recipeId, stepId });
    await bumpTally(ctx, step.recipeId, stepId, {
      testTaps: 1,
      lastTestTapAt: now,
    });
    return "saved";
  },
});

// Live counts for the tap area. Counts only: no browser IDs.
export const counts = query({
  args: { slug: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      reports: v.number(),
      testTaps: v.number(),
      lastTestTap: v.union(
        v.null(),
        v.object({ stepId: v.id("steps"), at: v.number() }),
      ),
      byStep: v.array(v.object({ stepId: v.id("steps"), reports: v.number() })),
    }),
  ),
  handler: async (ctx, { slug }) => {
    const recipe = await ctx.db
      .query("recipes")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!recipe) return null;
    const tallies = await ctx.db
      .query("tallies")
      .withIndex("by_recipe", (q) => q.eq("recipeId", recipe._id))
      .take(MAX_STEPS);

    let reports = 0;
    let testTaps = 0;
    let lastTestTap: { stepId: Id<"steps">; at: number } | null = null;
    for (const t of tallies) {
      reports += t.reports;
      testTaps += t.testTaps;
      if (
        t.lastTestTapAt !== undefined &&
        (lastTestTap === null || t.lastTestTapAt > lastTestTap.at)
      ) {
        lastTestTap = { stepId: t.stepId, at: t.lastTestTapAt };
      }
    }
    return {
      reports,
      testTaps,
      lastTestTap,
      byStep: tallies
        .filter((t) => t.reports > 0)
        .map((t) => ({ stepId: t.stepId, reports: t.reports })),
    };
  },
});

// Removes every report, test tap and tally for a recipe. Internal, run from
// the command line only (for example after testing). Run again if it returns
// more: true.
export const clearTaps = internalMutation({
  args: { slug: v.string() },
  returns: v.object({
    reports: v.number(),
    testTaps: v.number(),
    tallies: v.number(),
    more: v.boolean(),
  }),
  handler: async (ctx, { slug }) => {
    const recipe = await ctx.db
      .query("recipes")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!recipe) throw new Error(`No recipe "${slug}".`);
    const reports = await ctx.db
      .query("reports")
      .withIndex("by_recipe", (q) => q.eq("recipeId", recipe._id))
      .take(MAX_ROWS_PER_CLEAR);
    for (const r of reports) await ctx.db.delete("reports", r._id);
    const testTaps = await ctx.db
      .query("testTaps")
      .withIndex("by_recipe", (q) => q.eq("recipeId", recipe._id))
      .take(MAX_ROWS_PER_CLEAR);
    for (const t of testTaps) await ctx.db.delete("testTaps", t._id);
    const more =
      reports.length === MAX_ROWS_PER_CLEAR ||
      testTaps.length === MAX_ROWS_PER_CLEAR;
    let tallies = 0;
    if (!more) {
      const rows = await ctx.db
        .query("tallies")
        .withIndex("by_recipe", (q) => q.eq("recipeId", recipe._id))
        .take(MAX_STEPS);
      for (const t of rows) await ctx.db.delete("tallies", t._id);
      tallies = rows.length;
    }
    return {
      reports: reports.length,
      testTaps: testTaps.length,
      tallies,
      more,
    };
  },
});
