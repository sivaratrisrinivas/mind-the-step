import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Public later. Only fields known so far are required.
  recipes: defineTable({
    slug: v.string(),
    title: v.string(),
    sourceUrl: v.string(),
    rating: v.optional(v.number()),
    ratingCount: v.optional(v.number()),
    commentsRead: v.optional(v.number()),
    checkedOn: v.optional(v.string()),
    sourceName: v.optional(v.string()), // credit, e.g. "Natasha's Kitchen"
    ratingReadOn: v.optional(v.string()), // ISO date we read the rating
  }).index("by_slug", ["slug"]),

  // PUBLIC. Steps as short summaries in our own words, keeping the site's
  // group and step numbers. Never the site's own instructions.
  steps: defineTable({
    recipeId: v.id("recipes"),
    group: v.string(), // "Cookies" or "Frosting"
    number: v.number(),
    name: v.string(),
    summary: v.string(),
    commonMistake: v.optional(v.string()),
    // One short line for the red banner: what goes wrong at this step.
    warning: v.optional(v.string()),
    // What cooks reported, summarised in our own words, with how many said it.
    reported: v.optional(v.array(v.object({ text: v.string(), count: v.number() }))),
  }).index("by_recipe", ["recipeId"]),

  // PUBLIC as counts and links only. One row per AI-reviewed mention kept.
  // Holds no comment text.
  mentions: defineTable({
    recipeId: v.id("recipes"),
    stepId: v.id("steps"),
    siteCommentId: v.number(),
    sourceUrl: v.string(), // link to the original comment
  })
    .index("by_recipe", ["recipeId"])
    .index("by_step_and_siteCommentId", ["stepId", "siteCommentId"]),

  // Live taps. "Mine failed here" reports: one per browser per step, enforced
  // in taps:report. browserId is a random ID made in the browser; no names,
  // emails or other personal details. Public as counts only.
  reports: defineTable({
    recipeId: v.id("recipes"),
    stepId: v.id("steps"),
    browserId: v.string(),
  })
    .index("by_step_and_browser", ["stepId", "browserId"])
    .index("by_recipe", ["recipeId"]),

  // "Just trying it" taps. Always shown as tests, never counted as reports.
  testTaps: defineTable({
    recipeId: v.id("recipes"),
    stepId: v.id("steps"),
  }).index("by_recipe", ["recipeId"]),

  // Running totals per step, updated in the same mutation as each tap, so the
  // public count query reads one small row per step.
  tallies: defineTable({
    recipeId: v.id("recipes"),
    stepId: v.id("steps"),
    reports: v.number(),
    testTaps: v.number(),
    lastTestTapAt: v.optional(v.number()),
  })
    .index("by_recipe", ["recipeId"])
    .index("by_step", ["stepId"]),

  // PRIVATE. Never returned by a public function. No names, emails or pictures.
  comments: defineTable({
    recipeId: v.id("recipes"),
    siteCommentId: v.number(),
    sourceUrl: v.string(), // link to the comment on the original page
    text: v.string(),
    postedOn: v.string(), // ISO date-time from the page
  }).index("by_recipe_and_siteCommentId", ["recipeId", "siteCommentId"]),

  // PRIVATE. AI sorting labels for each comment (step labels such as "C3",
  // "unclear" or "no problem"). run 1 = first sort, run 2 = the one retest.
  aiLabels: defineTable({
    recipeId: v.id("recipes"),
    commentId: v.id("comments"),
    run: v.number(),
    labels: v.array(v.string()),
    reason: v.optional(v.string()),
  })
    .index("by_recipe_and_run", ["recipeId", "run"])
    .index("by_comment_and_run", ["commentId", "run"]),

  // PRIVATE. Which comment pages have been read, so the import skips them.
  commentPages: defineTable({
    recipeId: v.id("recipes"),
    page: v.number(),
    commentsSaved: v.number(),
    readOn: v.string(),
  }).index("by_recipe_and_page", ["recipeId", "page"]),
});
