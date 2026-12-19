/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import rateLimiterTest from "@convex-dev/rate-limiter/test";
import { api, internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const BROWSER = "browser-aaaaaaaaaaaaaaaa";

// Seeds a made-up recipe whose step 1 has `red` mentions and step 2 has
// `other` mentions.
async function addRecipe(
  t: ReturnType<typeof convexTest>,
  slug: string,
  red: number,
  other: number,
) {
  const url = `https://example.com/${slug}/`;
  await t.run(async (ctx) => {
    await ctx.db.insert("recipes", { slug, title: `Recipe ${slug}`, sourceUrl: url });
  });
  const mention = (number: number, id: number) => ({
    group: "Main",
    number,
    siteCommentId: id,
    sourceUrl: `${url}#c${id}`,
  });
  await t.mutation(internal.recipes.seedPage, {
    slug,
    sourceName: "Test",
    rating: 5,
    ratingCount: 1,
    ratingReadOn: "2026-12-19",
    commentsRead: 100,
    steps: [1, 2].map((n) => ({
      group: "Main",
      number: n,
      name: `Step ${n}`,
      summary: "Test.",
      warning: `Warning ${n}.`,
    })),
    mentions: [
      ...Array.from({ length: red }, (_, i) => mention(1, i + 1)),
      ...Array.from({ length: other }, (_, i) => mention(2, 1000 + i)),
    ],
  });
  return (await t.query(api.recipes.page, { slug }))!;
}

function setup() {
  const t = convexTest(schema, modules);
  rateLimiterTest.register(t);
  return t;
}

describe("small sample", () => {
  it("is shown when fewer than 10 mentions name a step", async () => {
    const t = setup();
    const page = await addRecipe(t, "few", 6, 3); // 9 mentions
    expect(page.mentionsNamingStep).toBe(9);
    expect(page.smallSample).toBe(true);
  });

  it("is not shown at 10 or more", async () => {
    const t = setup();
    const page = await addRecipe(t, "enough", 6, 4); // 10 mentions
    expect(page.mentionsNamingStep).toBe(10);
    expect(page.smallSample).toBe(false);
  });
});

describe("recipe list", () => {
  it("lists only recipes with steps, each with its red step", async () => {
    const t = setup();
    await addRecipe(t, "one", 6, 2);
    await t.run(async (ctx) => {
      // Read but not published: no steps.
      await ctx.db.insert("recipes", { slug: "unpublished", title: "No", sourceUrl: "https://example.com/x/" });
    });
    const list = await t.query(api.recipes.list, {});
    expect(list).toEqual([
      {
        slug: "one",
        title: "Recipe one",
        mentionsNamingStep: 8,
        smallSample: true,
        groupCount: 1,
        // Only the red step, with its warning and count. Step 2's warning stays hidden.
        redSteps: [
          { group: "Main", number: 1, stepsInGroup: 2, name: "Step 1", warning: "Warning 1.", mentions: 6 },
        ],
      },
    ]);
    expect(await t.query(api.recipes.page, { slug: "unpublished" })).toBeNull();
    expect(await t.query(api.recipes.page, { slug: "never-read" })).toBeNull();
  });
});

describe("recipe list and live taps", () => {
  it("reports and test taps never change the list's counts or red step", async () => {
    const t = setup();
    const page = await addRecipe(t, "one", 6, 4);
    const before = await t.query(api.recipes.list, {});
    for (let i = 0; i < 3; i++) {
      const browserId = `browser-${String(i).repeat(16)}`;
      await t.mutation(api.taps.report, { stepId: page.steps[1].id, browserId });
      await t.mutation(api.taps.testTap, { stepId: page.steps[1].id, browserId });
    }
    expect(await t.query(api.recipes.list, {})).toEqual(before);
    expect(before[0].redSteps.map((s) => s.number)).toEqual([1]);
    expect(before[0].smallSample).toBe(false);
  });
});

describe("taps are kept apart for each recipe", () => {
  it("a report on one recipe never changes another", async () => {
    const t = setup();
    const a = await addRecipe(t, "a", 6, 2);
    await addRecipe(t, "b", 6, 2);
    expect(await t.mutation(api.taps.report, { stepId: a.steps[0].id, browserId: BROWSER })).toBe("saved");
    expect((await t.query(api.taps.counts, { slug: "a" }))?.reports).toBe(1);
    const b = await t.query(api.taps.counts, { slug: "b" });
    expect(b?.reports).toBe(0);
    expect(b?.testTaps).toBe(0);
  });

  it("a test tap on one recipe never shows on another", async () => {
    const t = setup();
    await addRecipe(t, "a", 6, 2);
    const b = await addRecipe(t, "b", 6, 2);
    expect(await t.mutation(api.taps.testTap, { stepId: b.steps[0].id, browserId: BROWSER })).toBe("saved");
    const countsB = await t.query(api.taps.counts, { slug: "b" });
    expect(countsB?.testTaps).toBe(1);
    expect(countsB?.reports).toBe(0);
    expect(await t.query(api.taps.counts, { slug: "a" })).toEqual({
      reports: 0,
      testTaps: 0,
      lastTestTap: null,
      byStep: [],
    });
  });

  it("the same browser can report the same step number on two recipes", async () => {
    const t = setup();
    const a = await addRecipe(t, "a", 6, 2);
    const b = await addRecipe(t, "b", 6, 2);
    expect(await t.mutation(api.taps.report, { stepId: a.steps[0].id, browserId: BROWSER })).toBe("saved");
    expect(await t.mutation(api.taps.report, { stepId: b.steps[0].id, browserId: BROWSER })).toBe("saved");
    expect((await t.query(api.taps.counts, { slug: "a" }))?.reports).toBe(1);
    expect((await t.query(api.taps.counts, { slug: "b" }))?.reports).toBe(1);
  });

  it("clearing one recipe's taps leaves the other's alone", async () => {
    const t = setup();
    const a = await addRecipe(t, "a", 6, 2);
    const b = await addRecipe(t, "b", 6, 2);
    await t.mutation(api.taps.testTap, { stepId: a.steps[0].id, browserId: BROWSER });
    await t.mutation(api.taps.report, { stepId: b.steps[0].id, browserId: BROWSER });
    await t.mutation(internal.taps.clearTaps, { slug: "a" });
    expect((await t.query(api.taps.counts, { slug: "a" }))?.testTaps).toBe(0);
    expect((await t.query(api.taps.counts, { slug: "b" }))?.reports).toBe(1);
  });
});

describe("editing step text", () => {
  it("changes only the wording: step IDs, mentions and reports stay the same", async () => {
    const t = setup();
    const before = await addRecipe(t, "one", 6, 4);
    await t.run(async (ctx) => {
      const step = await ctx.db.get("steps", before.steps[0].id);
      await ctx.db.patch("steps", before.steps[0].id, {
        commonMistake: `Old mistake.`,
        reported: [{ text: "Old line", count: 4 }],
      });
      expect(step).not.toBeNull();
    });
    const withText = (await t.query(api.recipes.page, { slug: "one" }))!;
    await t.mutation(api.taps.report, { stepId: before.steps[0].id, browserId: BROWSER });
    await t.mutation(api.taps.testTap, { stepId: before.steps[1].id, browserId: BROWSER });
    const countsBefore = await t.query(api.taps.counts, { slug: "one" });
    const rowsBefore = await t.run(async (ctx) => ({
      steps: await ctx.db.query("steps").take(100),
      mentions: await ctx.db.query("mentions").take(100),
      reports: await ctx.db.query("reports").take(100),
    }));

    await t.mutation(internal.recipes.editStepText, {
      slug: "one",
      group: "Main",
      number: 1,
      warning: "New warning.",
      commonMistake: "New mistake.",
      reported: [{ text: "New line", count: 4 }],
    });

    const after = (await t.query(api.recipes.page, { slug: "one" }))!;
    expect(after.steps.map((s) => s.id)).toEqual(withText.steps.map((s) => s.id));
    expect(after.steps[0]).toEqual({
      ...withText.steps[0],
      warning: "New warning.",
      commonMistake: "New mistake.",
      reported: [{ text: "New line", count: 4 }],
    });
    expect(after.steps[1]).toEqual(withText.steps[1]);
    expect(await t.query(api.taps.counts, { slug: "one" })).toEqual(countsBefore);
    const rowsAfter = await t.run(async (ctx) => ({
      steps: await ctx.db.query("steps").take(100),
      mentions: await ctx.db.query("mentions").take(100),
      reports: await ctx.db.query("reports").take(100),
    }));
    expect(rowsAfter.mentions).toEqual(rowsBefore.mentions);
    expect(rowsAfter.reports).toEqual(rowsBefore.reports);
    expect(rowsAfter.steps.map((s) => s._id)).toEqual(rowsBefore.steps.map((s) => s._id));
    expect(rowsAfter.steps[1]).toEqual(rowsBefore.steps[1]);
  });

  it("refuses to change the reported counts", async () => {
    const t = setup();
    const page = await addRecipe(t, "one", 6, 4);
    await t.run(async (ctx) => {
      await ctx.db.patch("steps", page.steps[0].id, { reported: [{ text: "Old", count: 4 }] });
    });
    await expect(
      t.mutation(internal.recipes.editStepText, {
        slug: "one",
        group: "Main",
        number: 1,
        reported: [{ text: "New", count: 5 }],
      }),
    ).rejects.toThrow(/counts must not change/);
  });
});
