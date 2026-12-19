# Hackathon log

- **Project:** Mind the Step
- **Event:** Build Break
- **What it does:** Shows home cooks which step of a recipe goes wrong most, before they start cooking.
- **Live app:** https://quick-wildebeest-272.convex.site
- **Repo:** https://github.com/sivaratrisrinivas/mind-the-step
- **Frontend:** Convex static hosting
- **Convex deployment:** https://quick-wildebeest-272.convex.cloud
- **Components:** @convex-dev/static-hosting, @convex-dev/rate-limiter
- **Partner stack:** convex, firecrawl
- **Convex features:** schema with indexes, public queries and mutations, internal actions and mutations, live queries, environment variables, registered components, convex-test tests
- **Auth:** none
- **AI models:** none in the app. Comments were sorted once, offline, by AI sub-agents in Claude Code.
- **Started:** 2026-12-18T15:33:37Z
- **Last updated:** 2026-12-19T07:55:00Z

## Partner evidence

- **Convex:** schema with public, private and live-tap tables (`convex/schema.ts`); public queries `recipes:page` and `recipes:list` (`convex/recipes.ts`); public mutations `taps:report`, `taps:testTap` and query `taps:counts` (`convex/taps.ts`); rate limiter and static hosting components (`convex/convex.config.ts`); tests (`convex/taps.test.ts`, `convex/recipes.test.ts`).
- **Firecrawl:** internal action `commentImport:importCommentPages` calls the Firecrawl scrape API to read recipe comment pages (`convex/commentImport.ts`). The key is a Convex environment variable.

## Log

### 2026-12-18 - a4fdcf5
Created the React and Vite Convex app and connected it to a Convex cloud project. The page shows only the name "Mind the Step" and the tagline. Registered `@convex-dev/static-hosting` to serve the site from Convex (`src/App.tsx`, `convex/convex.config.ts`). Removed the template's sample functions and table.

### 2026-12-18 - working tree
Deployed the backend and the static site to Convex production. The page is live at the link above.

### 2026-12-18 - ddc3854, ce723b6
Added the private Firecrawl comment import as an internal Convex action. Read 5 comment pages each for tiramisu (116 reader comments) and raspberry macarons (142). A second run added nothing. 10 Firecrawl credits used.

### 2026-12-18 - 4860cf7
Added the private AI label table and internal label functions. Two separate AI sorts of the 142 macarons comments agreed on 133 (94%), and on 29 of 38 (76%) that either sort called a problem. A third AI settled the 9 disagreements. An AI reviewer left out 4 of the 21 comments that name a step, leaving 18 mentions.

### 2026-12-18 - 216ba3c
Added the recipe page: public `steps` and `mentions` tables, public query `recipes:page`, warning banner for the red step (Cookies, step 6: Bake and fill, 8 of 18 mentions). No comment text reaches the browser.

### 2026-12-18 - 020a300
Added live taps: "Mine failed here" (one report per browser per step, enforced on the server) and "Just trying it" (test taps, never counted), both rate limited with `@convex-dev/rate-limiter`. Counts update live on every open screen. 9 convex-test tests pass.

### 2026-12-18 - 5f9f180
Wrote the README with two screenshots (`docs/phone.png`, `docs/laptop.png`).

### 2026-12-18 - production deploy
Deployed 5f9f180 to Convex production and uploaded the site. Production holds only the recipe page data: 1 recipe, 9 step summaries, 18 mention links. No comments, AI labels or reports. Checked the live link at phone and laptop sizes: red step Cookies, step 6, counts match, links open, no console errors. One "Just trying it" test tap was sent; the report count stayed at "No reports yet".

### 2026-12-19 - 051c7d5
Made the page clear at a glance: tagline under the name, a one-line warning in the red banner, the banner count worked out from live numbers, the stair logo as the page icon, and share tags. Deployed to production. The one old test tap on production was removed; production had 0 real reports.

### 2026-12-19 - debbf99
The comment import and the sorting labels now cover cream puffs and pavlova. Cream puffs: 5 comment pages, 113 reader comments read. Two AI sorts agreed on 112 of 113 (99%). No step could reach 5 mentions (the most was 3), so cream puffs was dropped. Pavlova: 5 comment pages, 130 reader comments read. Two AI sorts agreed on 129 of 130 (99%), and on 18 of 19 (95%) that either sort called a problem. A third AI settled the 1 disagreement. An AI reviewer left out 5 of the 13 comments that name a step, leaving 8 mentions. 10 Firecrawl credits used for the two imports.

### 2026-12-19 - f1e7d45
Added pavlova to the app: each recipe opens at its own link (`/pavlova`), `/` still opens macarons, "Other recipes we read" near the bottom of each page (public query `recipes:list`), a friendly message with the recipe list and a home link for an unknown recipe, and a "Small sample" label when fewer than 10 mentions name a step. Pavlova's red step: Mini pavlovas, step 1: Whip the meringue, 6 of 8 mentions. 7 new tests (16 in all) cover the small sample rule and taps kept apart for each recipe.

### 2026-12-19 - 0d69630
Fixed a CSS mistake from f1e7d45 that made the banner button always white and hid the "Small sample" outline. Added a white focus ring on the red banner, and messages for a slow or lost connection. Retook the phone and laptop screenshots and added one of pavlova (`docs/pavlova.png`). Updated the README for two recipes, with the numbers for both and the two recipes read but not published (tiramisu, cream puffs).

### 2026-12-19 - production deploy
Deployed 0d69630 to Convex production, added pavlova's public page data and uploaded the site. Production holds 2 recipes, 15 step summaries and 26 mention links; no comments or AI labels. Checked both recipes at 360, 390 and 1366 wide: counts, banner, all 14 red-step comment links, switching recipes, refresh, back and an unknown link, with no console errors. One "Just trying it" tap on pavlova showed live on a second screen and left macarons unchanged; it was then removed, since pavlova had 0 real reports.
