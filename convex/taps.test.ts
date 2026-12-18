/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import rateLimiterTest from "@convex-dev/rate-limiter/test";
import { api, internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const SLUG = "test-recipe";
const URL = "https://example.com/test-recipe/";
const BROWSER_A = "browser-aaaaaaaaaaaaaaaa";
const BROWSER_B = "browser-bbbbbbbbbbbbbbbb";

// A made-up recipe: step 2 has 6 of 8 mentions, so it is the one red step.
async function setup() {
  const t = convexTest(schema, modules);
  rateLimiterTest.register(t);
  await t.run(async (ctx) => {
    await ctx.db.insert("recipes", {
      slug: SLUG,
      title: "Test recipe",
      sourceUrl: URL,
    });
  });
  const steps = [1, 2, 3].map((n) => ({
    group: "Main",
    number: n,
    name: `Step ${n}`,
    summary: "Test summary.",
  }));
  const mentions = [
    ...[1, 2, 3, 4, 5, 6].map((i) => ({
      group: "Main",
      number: 2,
      siteCommentId: i,
      sourceUrl: `${URL}#c${i}`,
    })),
    { group: "Main", number: 1, siteCommentId: 7, sourceUrl: `${URL}#c7` },
    { group: "Main", number: 3, siteCommentId: 8, sourceUrl: `${URL}#c8` },
  ];
  await t.mutation(internal.recipes.seedPage, {
    slug: SLUG,
    sourceName: "Test",
    rating: 5,
    ratingCount: 1,
    ratingReadOn: "2026-12-18",
    commentsRead: 10,
    steps,
    mentions,
  });
  const page = (await t.query(api.recipes.page, { slug: SLUG }))!;
  const [s1, s2, s3] = page.steps;
  return { t, s1, s2, s3 };
}

describe("live taps", () => {
  it("saves a normal report and counts it", async () => {
    const { t, s3 } = await setup();
    expect(
      await t.mutation(api.taps.report, {
        stepId: s3.id,
        browserId: BROWSER_A,
      }),
    ).toBe("saved");
    const counts = await t.query(api.taps.counts, { slug: SLUG });
    expect(counts).toEqual({
      reports: 1,
      testTaps: 0,
      lastTestTap: null,
      byStep: [{ stepId: s3.id, reports: 1 }],
    });
  });

  it("starts at zero reports", async () => {
    const { t } = await setup();
    const counts = await t.query(api.taps.counts, { slug: SLUG });
    expect(counts?.reports).toBe(0);
    expect(counts?.testTaps).toBe(0);
  });

  it("adds nothing for a repeat report from the same browser", async () => {
    const { t, s3 } = await setup();
    await t.mutation(api.taps.report, { stepId: s3.id, browserId: BROWSER_A });
    expect(
      await t.mutation(api.taps.report, {
        stepId: s3.id,
        browserId: BROWSER_A,
      }),
    ).toBe("alreadyReported");
    expect((await t.query(api.taps.counts, { slug: SLUG }))?.reports).toBe(1);
    // A different browser can still report the same step.
    expect(
      await t.mutation(api.taps.report, {
        stepId: s3.id,
        browserId: BROWSER_B,
      }),
    ).toBe("saved");
    expect((await t.query(api.taps.counts, { slug: SLUG }))?.reports).toBe(2);
  });

  it("rate limits test taps from one browser", async () => {
    const { t, s1 } = await setup();
    const results = [];
    for (let i = 0; i < 8; i++) {
      results.push(
        await t.mutation(api.taps.testTap, {
          stepId: s1.id,
          browserId: BROWSER_A,
        }),
      );
    }
    expect(results.filter((r) => r === "saved")).toHaveLength(5);
    expect(results.slice(5)).toEqual([
      "rateLimited",
      "rateLimited",
      "rateLimited",
    ]);
    expect((await t.query(api.taps.counts, { slug: SLUG }))?.testTaps).toBe(5);
  });

  it("rate limits reports from one browser across many steps", async () => {
    const t = convexTest(schema, modules);
    rateLimiterTest.register(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("recipes", {
        slug: SLUG,
        title: "Test recipe",
        sourceUrl: URL,
      });
    });
    const steps = [1, 2, 3, 4, 5, 6, 7].map((n) => ({
      group: "Main",
      number: n,
      name: `Step ${n}`,
      summary: "x",
    }));
    await t.mutation(internal.recipes.seedPage, {
      slug: SLUG,
      sourceName: "Test",
      rating: 5,
      ratingCount: 1,
      ratingReadOn: "2026-12-18",
      commentsRead: 1,
      steps,
      mentions: [],
    });
    const page = (await t.query(api.recipes.page, { slug: SLUG }))!;
    const results = [];
    for (const s of page.steps) {
      results.push(
        await t.mutation(api.taps.report, {
          stepId: s.id,
          browserId: BROWSER_A,
        }),
      );
    }
    expect(results).toEqual([
      "saved",
      "saved",
      "saved",
      "saved",
      "saved",
      "rateLimited",
      "rateLimited",
    ]);
    expect((await t.query(api.taps.counts, { slug: SLUG }))?.reports).toBe(5);
  });

  it("never counts a 'Just trying it' tap as a report", async () => {
    const { t, s2 } = await setup();
    expect(
      await t.mutation(api.taps.testTap, {
        stepId: s2.id,
        browserId: BROWSER_A,
      }),
    ).toBe("saved");
    const counts = (await t.query(api.taps.counts, { slug: SLUG }))!;
    expect(counts.reports).toBe(0);
    expect(counts.byStep).toEqual([]);
    expect(counts.testTaps).toBe(1);
    expect(counts.lastTestTap?.stepId).toBe(s2.id);
    // A test tap does not use up the browser's one report for that step.
    expect(
      await t.mutation(api.taps.report, {
        stepId: s2.id,
        browserId: BROWSER_A,
      }),
    ).toBe("saved");
  });

  it("rejects an invalid step", async () => {
    const { t, s1, s2 } = await setup();
    // A real step ID that has since been deleted.
    await t.run(async (ctx) => ctx.db.delete("steps", s1.id));
    await expect(
      t.mutation(api.taps.report, { stepId: s1.id, browserId: BROWSER_A }),
    ).rejects.toThrow(/UNKNOWN_STEP|No such step/);
    await expect(
      t.mutation(api.taps.testTap, { stepId: s1.id, browserId: BROWSER_A }),
    ).rejects.toThrow(/UNKNOWN_STEP|No such step/);
    // Not a step ID at all.
    await expect(
      t.mutation(api.taps.report, {
        stepId: "not-a-step" as typeof s1.id,
        browserId: BROWSER_A,
      }),
    ).rejects.toThrow();
    // A bad browser ID.
    await expect(
      t.mutation(api.taps.report, { stepId: s2.id, browserId: "x" }),
    ).rejects.toThrow();
    expect((await t.query(api.taps.counts, { slug: SLUG }))?.reports).toBe(0);
  });

  it("keeps the red step the same after many reports", async () => {
    const { t, s1, s3 } = await setup();
    const before = await t.query(api.recipes.page, { slug: SLUG });
    expect(before!.steps.filter((s) => s.red).map((s) => s.number)).toEqual([
      2,
    ]);
    // 40 different browsers report step 1, 40 report step 3.
    for (let i = 0; i < 40; i++) {
      const id = `browser-${String(i).padStart(16, "0")}`;
      await t.mutation(api.taps.report, { stepId: s1.id, browserId: id });
      await t.mutation(api.taps.report, { stepId: s3.id, browserId: id });
    }
    expect((await t.query(api.taps.counts, { slug: SLUG }))?.reports).toBe(60); // capped by the 60-a-minute limit for all
    const after = await t.query(api.recipes.page, { slug: SLUG });
    expect(after).toEqual(before);
  });

  it("clearTaps removes every report and test tap", async () => {
    const { t, s1 } = await setup();
    await t.mutation(api.taps.report, { stepId: s1.id, browserId: BROWSER_A });
    await t.mutation(api.taps.testTap, { stepId: s1.id, browserId: BROWSER_A });
    await t.mutation(internal.taps.clearTaps, { slug: SLUG });
    expect(await t.query(api.taps.counts, { slug: SLUG })).toEqual({
      reports: 0,
      testTaps: 0,
      lastTestTap: null,
      byStep: [],
    });
  });
});
