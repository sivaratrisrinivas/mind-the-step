// The recipe page. The one public query here reads only the recipes, steps
// and mentions tables: it never reads the private comments table, so no
// comment text can reach a browser. It returns counts, our own summaries and
// links to the original comments.
import { v } from "convex/values";
import { internalMutation, query, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";

// Red step rule (BUILD_PLAN.md, Step 3): at least 5 AI-reviewed mentions and
// at least 25% of the AI-reviewed mentions that name a step. At most two; if
// more qualify, the two with the most mentions.
const RED_MIN_MENTIONS = 5;
const RED_MIN_SHARE = 0.25;
const RED_MAX_STEPS = 2;
const MAX_STEPS = 50;
const MAX_MENTIONS = 1000;
const MAX_RECIPES = 20;
// Fewer AI-reviewed mentions that name a step than this: the page shows the
// plain "so we are less sure" warning.
const SMALL_SAMPLE_BELOW = 10;

// Steps, mention links and red steps for one recipe, worked out from the
// public tables only.
async function loadSteps(ctx: QueryCtx, recipe: Doc<"recipes">) {
  const steps = await ctx.db
    .query("steps")
    .withIndex("by_recipe", (q) => q.eq("recipeId", recipe._id))
    .take(MAX_STEPS);
  const mentions = await ctx.db
    .query("mentions")
    .withIndex("by_recipe", (q) => q.eq("recipeId", recipe._id))
    .take(MAX_MENTIONS);

  const linksByStep = new Map<string, string[]>();
  for (const m of mentions) {
    const list = linksByStep.get(m.stepId) ?? [];
    list.push(m.sourceUrl);
    linksByStep.set(m.stepId, list);
  }
  const total = mentions.length;

  const red = new Set(
    steps
      .map((s) => ({ id: s._id, n: linksByStep.get(s._id)?.length ?? 0 }))
      .filter(({ n }) => n >= RED_MIN_MENTIONS && total > 0 && n / total >= RED_MIN_SHARE)
      .sort((a, b) => b.n - a.n)
      .slice(0, RED_MAX_STEPS)
      .map(({ id }) => id),
  );

  const groupOrder = new Map<string, number>();
  for (const s of steps) if (!groupOrder.has(s.group)) groupOrder.set(s.group, s._creationTime);
  const sorted = steps.sort(
    (a, b) => groupOrder.get(a.group)! - groupOrder.get(b.group)! || a.number - b.number,
  );
  return { steps: sorted, linksByStep, red, total };
}

const reportedValidator = v.array(v.object({ text: v.string(), count: v.number() }));

export const page = query({
  args: { slug: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      title: v.string(),
      sourceUrl: v.string(),
      sourceName: v.union(v.string(), v.null()),
      rating: v.union(v.number(), v.null()),
      ratingCount: v.union(v.number(), v.null()),
      ratingReadOn: v.union(v.string(), v.null()),
      commentsRead: v.union(v.number(), v.null()),
      mentionsNamingStep: v.number(),
      smallSample: v.boolean(),
      steps: v.array(
        v.object({
          id: v.id("steps"), // needed by the tap buttons
          group: v.string(),
          number: v.number(),
          name: v.string(),
          summary: v.string(),
          mentions: v.number(),
          red: v.boolean(),
          commonMistake: v.union(v.string(), v.null()),
          warning: v.union(v.string(), v.null()),
          reported: reportedValidator,
          links: v.array(v.string()),
        }),
      ),
    }),
  ),
  handler: async (ctx, { slug }) => {
    const recipe = await ctx.db
      .query("recipes")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!recipe) return null;
    const { steps, linksByStep, red, total } = await loadSteps(ctx, recipe);
    // A recipe without seeded steps is not published.
    if (steps.length === 0) return null;

    return {
      title: recipe.title,
      sourceUrl: recipe.sourceUrl,
      sourceName: recipe.sourceName ?? null,
      rating: recipe.rating ?? null,
      ratingCount: recipe.ratingCount ?? null,
      ratingReadOn: recipe.ratingReadOn ?? null,
      commentsRead: recipe.commentsRead ?? null,
      mentionsNamingStep: total,
      smallSample: total < SMALL_SAMPLE_BELOW,
      steps: steps.map((s) => {
          const isRed = red.has(s._id);
          const links = linksByStep.get(s._id) ?? [];
          return {
            id: s._id,
            group: s.group,
            number: s.number,
            name: s.name,
            summary: s.summary,
            mentions: links.length,
            red: isRed,
            // The detail is shown only for red steps.
            commonMistake: isRed ? (s.commonMistake ?? null) : null,
            warning: isRed ? (s.warning ?? null) : null,
            reported: isRed ? (s.reported ?? []) : [],
            links: isRed ? [...links].sort() : [],
          };
        }),
    };
  },
});

// Every published recipe (one with steps) with its red steps, for the home
// page cards: names, our own warning line and counts only. The fields beyond
// slug, title and the step names were added for the redesign; older pages
// ignore them.
export const list = query({
  args: {},
  returns: v.array(
    v.object({
      slug: v.string(),
      title: v.string(),
      mentionsNamingStep: v.number(),
      smallSample: v.boolean(),
      // How many step groups the recipe has (e.g. Cookies and Frosting = 2),
      // so the page can say "Cookies, step 6" or "Step 1 of 6".
      groupCount: v.number(),
      redSteps: v.array(
        v.object({
          group: v.string(),
          number: v.number(),
          stepsInGroup: v.number(),
          name: v.string(),
          warning: v.union(v.string(), v.null()),
          mentions: v.number(),
        }),
      ),
    }),
  ),
  handler: async (ctx) => {
    const recipes = await ctx.db.query("recipes").take(MAX_RECIPES);
    const out = [];
    for (const recipe of recipes) {
      const { steps, red, linksByStep, total } = await loadSteps(ctx, recipe);
      if (steps.length === 0) continue;
      out.push({
        slug: recipe.slug,
        title: recipe.title,
        mentionsNamingStep: total,
        smallSample: total < SMALL_SAMPLE_BELOW,
        groupCount: new Set(steps.map((s) => s.group)).size,
        redSteps: steps
          .filter((s) => red.has(s._id))
          .map((s) => ({
            group: s.group,
            number: s.number,
            stepsInGroup: steps.filter((o) => o.group === s.group).length,
            name: s.name,
            warning: s.warning ?? null,
            mentions: linksByStep.get(s._id)?.length ?? 0,
          })),
      });
    }
    return out;
  },
});

// Replaces a recipe's public page data: facts, steps and the AI-reviewed
// mentions kept. Internal, run by Srinivas from the command line only.
export const seedPage = internalMutation({
  args: {
    slug: v.string(),
    sourceName: v.string(),
    rating: v.number(),
    ratingCount: v.number(),
    ratingReadOn: v.string(),
    commentsRead: v.number(),
    steps: v.array(
      v.object({
        group: v.string(),
        number: v.number(),
        name: v.string(),
        summary: v.string(),
        commonMistake: v.optional(v.string()),
        warning: v.optional(v.string()),
        reported: v.optional(reportedValidator),
      }),
    ),
    mentions: v.array(
      v.object({
        group: v.string(),
        number: v.number(),
        siteCommentId: v.number(),
        sourceUrl: v.string(),
      }),
    ),
  },
  returns: v.object({ steps: v.number(), mentions: v.number() }),
  handler: async (ctx, args) => {
    const recipe = await ctx.db
      .query("recipes")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();
    if (!recipe) throw new Error(`No recipe "${args.slug}".`);
    if (args.steps.length > MAX_STEPS) throw new Error("Too many steps.");
    if (args.mentions.length > MAX_MENTIONS) throw new Error("Too many mentions.");

    await ctx.db.patch("recipes", recipe._id, {
      sourceName: args.sourceName,
      rating: args.rating,
      ratingCount: args.ratingCount,
      ratingReadOn: args.ratingReadOn,
      commentsRead: args.commentsRead,
    });

    // Start clean, so running the seed twice gives the same result.
    const oldMentions = await ctx.db
      .query("mentions")
      .withIndex("by_recipe", (q) => q.eq("recipeId", recipe._id))
      .take(MAX_MENTIONS);
    for (const m of oldMentions) await ctx.db.delete("mentions", m._id);
    const oldSteps = await ctx.db
      .query("steps")
      .withIndex("by_recipe", (q) => q.eq("recipeId", recipe._id))
      .take(MAX_STEPS);
    for (const s of oldSteps) await ctx.db.delete("steps", s._id);

    const stepIds = new Map<string, (typeof oldSteps)[number]["_id"]>();
    for (const s of args.steps) {
      const key = `${s.group}#${s.number}`;
      if (stepIds.has(key)) throw new Error(`Step ${key} appears twice.`);
      stepIds.set(key, await ctx.db.insert("steps", { recipeId: recipe._id, ...s }));
    }

    const seen = new Set<string>();
    for (const m of args.mentions) {
      const key = `${m.group}#${m.number}`;
      const stepId = stepIds.get(key);
      if (!stepId) throw new Error(`Mention for unknown step ${key}.`);
      if (!m.sourceUrl.startsWith(recipe.sourceUrl)) {
        throw new Error(`Link ${m.sourceUrl} is not on the recipe page.`);
      }
      const dup = `${key}|${m.siteCommentId}`;
      if (seen.has(dup)) throw new Error(`Mention ${dup} appears twice.`);
      seen.add(dup);
      await ctx.db.insert("mentions", {
        recipeId: recipe._id,
        stepId,
        siteCommentId: m.siteCommentId,
        sourceUrl: m.sourceUrl,
      });
    }
    return { steps: args.steps.length, mentions: args.mentions.length };
  },
});

// Changes only the wording saved on one step (warning, common mistake, what
// cooks reported). It patches that step in place, so step IDs, mention links
// and saved reports stay exactly as they are. Never use seedPage for a wording
// change: it deletes and recreates the steps, which gives them new IDs.
// Internal, run by Srinivas from the command line only.
export const editStepText = internalMutation({
  args: {
    slug: v.string(),
    group: v.string(),
    number: v.number(),
    warning: v.optional(v.string()),
    commonMistake: v.optional(v.string()),
    reported: v.optional(reportedValidator),
  },
  returns: v.id("steps"),
  handler: async (ctx, { slug, group, number, ...text }) => {
    const recipe = await ctx.db
      .query("recipes")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();
    if (!recipe) throw new Error(`No recipe "${slug}".`);
    const steps = await ctx.db
      .query("steps")
      .withIndex("by_recipe", (q) => q.eq("recipeId", recipe._id))
      .take(MAX_STEPS);
    const step = steps.find((s) => s.group === group && s.number === number);
    if (!step) throw new Error(`No step ${group} ${number} in "${slug}".`);
    const patch: Partial<Pick<Doc<"steps">, "warning" | "commonMistake" | "reported">> = {};
    if (text.warning !== undefined) patch.warning = text.warning;
    if (text.commonMistake !== undefined) patch.commonMistake = text.commonMistake;
    if (text.reported !== undefined) {
      // Wording only: the counts must stay the same.
      const old = step.reported ?? [];
      if (
        old.length !== text.reported.length ||
        old.some((r, i) => r.count !== text.reported![i].count)
      ) {
        throw new Error("The reported counts must not change.");
      }
      patch.reported = text.reported;
    }
    if (Object.keys(patch).length === 0) throw new Error("Nothing to change.");
    await ctx.db.patch("steps", step._id, patch);
    return step._id;
  },
});
