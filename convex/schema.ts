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
  }).index("by_slug", ["slug"]),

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
