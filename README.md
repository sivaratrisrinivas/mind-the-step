# Mind the Step

**See which step of a recipe goes wrong most, before you start cooking.**

Live app: https://quick-wildebeest-272.convex.site

Built for [Build Break](https://buildbreak.sh), the Convex hackathon, with Firecrawl as the partner tool.

| Phone | Laptop | Pavlova |
|---|---|---|
| <img src="docs/phone.png" alt="Mind the Step on a phone: the Raspberry Macarons page with a red warning for Cookies, step 6: Bake and fill" width="260"> | <img src="docs/laptop.png" alt="Mind the Step on a laptop: the same page with the red warning and the list of steps" width="480"> | <img src="docs/pavlova.png" alt="Mind the Step on a phone: the Pavlova page with a red warning for Mini pavlovas, step 1: Whip the meringue, marked Small sample" width="260"> |

## What it does

A recipe with a high star rating can still have one step where many cooks trip up. Mind the Step reads the public reader comments on a recipe, finds the comments where a cook says something went wrong, and shows which step they blame.

It covers two recipes today, both from Natasha's Kitchen. Each has its own link:

| Recipe | Link | Comments read | AI-reviewed mentions that name a step | Red step |
|---|---|---|---|---|
| [Raspberry Macarons](https://natashaskitchen.com/raspberry-macarons-recipe-video-tutorial/) | [/raspberry-macarons](https://quick-wildebeest-272.convex.site/raspberry-macarons) (also the home page) | 142 | 18 | **Cookies, step 6: Bake and fill**, 8 of 18 |
| [Pavlova](https://natashaskitchen.com/pavlova-recipe/) | [/pavlova](https://quick-wildebeest-272.convex.site/pavlova) | 130 | 8 | **Mini pavlovas, step 1: Whip the meringue**, 6 of 8 |

Pavlova has fewer than 10 mentions that name a step, so its page marks the count "Small sample".

Open the red step to see the common mistake, short summaries in our own words and links to the original comments.

Below the steps, a cook can tap **Mine failed here** (after "Did you cook this recipe?") or **Just trying it**, which is a test tap. Both appear on every open screen at once, without a refresh.

## Key features

- **One link per recipe.** The home page opens on macarons, with "Other recipes we read" near the bottom. Each recipe link works when opened directly or after a refresh. An unknown link says "We haven't read this one yet" and lists the recipes.
- **Red steps.** A step turns red only with at least 5 AI-reviewed mentions and at least 25% of the mentions that name a step. A recipe shows 0, 1 or 2 red steps, never a forced one.
- **Three numbers kept apart.** Comment counts, live reports and test taps are never added together.
- **Live reports.** One report per browser per step, enforced on the server, plus rate limits. The page says "No reports yet" at zero and "N reports, not checked" after that. Reports never change which step is red.
- **Test taps.** "Just trying it" shows up live, labelled "Test tap. Not counted."
- **No comment text in the browser.** The public functions return counts, our own summaries and links, never comment text or names.

## How it works

```
Srinivas runs the import (internal only)
  -> Convex internal action calls Firecrawl
  -> recipe comment pages, read slowly
  -> private comments table (text, date, link; no names)
  -> comments sorted by step with AI
  -> public tables: steps (our own summaries) and mentions (links only)
  -> React page shows the red steps

A cook taps "Mine failed here" or "Just trying it"
  -> Convex mutation (one report per browser per step, rate limited)
  -> every open screen updates
```

### How the comments were sorted

Comments were sorted by AI and compared with a second, separate AI sort. A third AI settled disagreements, and a fourth reviewed every comment naming a step; doubtful ones were left out. No person checked them.

| | Raspberry Macarons | Pavlova |
|---|---|---|
| Comments read | 142 | 130 |
| Two AI sorts agreed, all comments | 133 of 142 (94%) | 129 of 130 (99%) |
| Two AI sorts agreed, comments either sort called a problem | 29 of 38 (76%) | 18 of 19 (95%) |
| Disagreements settled by a third AI | 9 | 1 |
| Comments naming a step, before the AI review | 21 | 13 |
| Called doubtful by the AI reviewer and left out | 4 | 5 |
| AI-reviewed mentions kept | 18 (from 17 comments) | 8 |

Agreement is between two AI sorts, not accuracy. The third AI was not told which sort gave which answer.

- A comment counts only when the writer followed the recipe and describes a bad result they had. Questions, praise, tips, changed recipes and fears of what might go wrong do not count. A bad result with no step named is "unclear" and is not counted against any step.

## How Convex is used

- **Database and schema** (`convex/schema.ts`): `recipes`, `steps` and `mentions` are public. `comments`, `aiLabels` and `commentPages` are private and never read by a public function. `reports`, `testTaps` and `tallies` hold the live taps.
- **Public functions:**
  - `recipes:list` returns each published recipe's name and red steps, for "Other recipes we read".
  - `recipes:page` returns the recipe facts, the steps as our own summaries, mention counts, which steps are red, and comment links for red steps.
  - `taps:report` saves one "Mine failed here" report per browser per step.
  - `taps:testTap` saves a "Just trying it" test tap.
  - `taps:counts` returns live report and test tap totals, with no browser IDs.
- **Internal functions** for the Firecrawl import, the AI labels, seeding the page and clearing taps. Strangers cannot run them, so they cannot spend Firecrawl credits.
- **Live updates:** every `useQuery` is a live subscription, so taps appear on every screen at once.
- **Components:** `@convex-dev/rate-limiter` limits both kinds of tap, per browser and for everyone. `@convex-dev/static-hosting` serves the site from Convex.
- **Environment variables:** the Firecrawl key lives only in the Convex deployment's environment variables.

## How Firecrawl is used

`convex/commentImport.ts` is an internal Convex action that calls the Firecrawl scrape API to read a recipe's comment pages. It reads at most five comment pages per recipe, waits 12 seconds between pages, retries a failed page at most twice and stops on any block. It skips pages it has already saved, so running it twice adds nothing. Commenters' names and the site team's replies are left out.

## Run it yourself

You need Node, npm and a Convex account.

```sh
git clone https://github.com/sivaratrisrinivas/mind-the-step.git
cd mind-the-step
npm install
npm run dev        # starts Convex and the Vite site
npm test           # runs the tap and recipe tests
npm run build      # type check and production build
```

The import needs a Firecrawl key in the Convex deployment, set with `npx convex env set FIRECRAWL_API_KEY ...` and never committed. The recipe page data (steps and mention links) is loaded with the internal `recipes:seedPage` function.

To deploy: `npx convex deploy -y`, then `npx @convex-dev/static-hosting upload --build --prod`.

## Limits

- Two recipes, from one site. We use only sites whose terms allow this kind of use, and that is one site so far.
- We also read two other recipes from the same site and did not publish them, because they did not pass our rule (keep a recipe only if at least 10 comments report a problem and at least one step has at least 5 AI-reviewed mentions and 25% of them). Tiramisu: 116 comments read, and an AI pass found only 7 that report a problem. Cream puffs: 113 comments read, but no step could reach 5 mentions (the most was 3). The rule was not loosened.
- Pavlova's red step rests on 8 mentions, a small sample.
- Commenters are not a fair sample of all cooks. The counts show where people report trouble, not how often the recipe fails.
- The sorting is AI only. No person checked it, and it can make mistakes.
- Live reports have just opened, and there are none yet. Reports are not checked, and without accounts a determined person could fake some. One report per browser per step and the rate limits only reduce that.

## Source and credit

The recipe and all reader comments belong to [Natasha's Kitchen](https://natashaskitchen.com/). Thank you for the recipe and for allowing this use. Mind the Step shows only counts, short summaries in our own words and links back to the original comments. It never shows the site's instructions, photos or comments.

This project is noncommercial: no ads, no sign-up, no paid features, and the data is never sold or shared. If an author asks, we remove their recipe and delete its saved comments the same day.

## License

See [LICENSE.txt](LICENSE.txt).
