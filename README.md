# Mind the Step

**See which step of a recipe goes wrong most, before you start cooking.**

Live app: https://quick-wildebeest-272.convex.site

Built for [Build Break](https://buildbreak.sh), the Convex hackathon, with Firecrawl as the partner tool.

| Home | Recipe | Pavlova | Report |
|---|---|---|---|
| <img src="docs/home.png" alt="Home on a phone: two recipe cards, Raspberry Macarons and Pavlova, each with the step to watch and what goes wrong" width="200"> | <img src="docs/phone.png" alt="The Raspberry Macarons screen on a phone: a red warning for Cookies, step 6: Bake and fill, and the line Of 18 problems we could place, 8 were here" width="200"> | <img src="docs/pavlova.png" alt="The Pavlova screen on a phone: a red warning for Step 1 of 6: Whip the meringue, with the line That is a small number, so we are less sure" width="200"> | <img src="docs/report.png" alt="The thank-you screen after a test tap, saying This is not counted" width="200"> |

<img src="docs/laptop.png" alt="The Raspberry Macarons screen on a laptop: the title on the left, the red warning and the main button on the right" width="640">

## What it does

A recipe with a high star rating can still have one step where many cooks trip up. Mind the Step reads the public reader comments on a recipe, finds the comments where a cook says something went wrong, and shows which step they blame. Its one job: "Before I cook this, show me which step goes wrong and what happens."

It covers two recipes today, both from Natasha's Kitchen:

| Recipe | Link | Comments read | Problems we could place (the comment named a step) | Step to watch |
|---|---|---|---|---|
| [Raspberry Macarons](https://natashaskitchen.com/raspberry-macarons-recipe-video-tutorial/) | [/raspberry-macarons](https://quick-wildebeest-272.convex.site/raspberry-macarons) | 142 | 18 | **Cookies, step 6: Bake and fill**, 8 of 18 |
| [Pavlova](https://natashaskitchen.com/pavlova-recipe/) | [/pavlova](https://quick-wildebeest-272.convex.site/pavlova) | 130 | 8 | **Step 1 of 6: Whip the meringue**, 6 of 8 |

## The screens

Every screen has its own link, which works when opened directly or after a refresh.

- **Home** (`/`): "See where recipes go wrong, before you start." Two recipe cards. Each already shows its step to watch and what goes wrong, so the short answer needs no tap.
- **Recipe** (`/<recipe>`): the step to watch in a red block, what goes wrong, and the count in plain words, such as "Of 18 problems we could place, 8 were here." Pavlova adds "That is a small number, so we are less sure." The main button, "Open the recipe at Natasha's Kitchen", opens the original recipe in a new tab. Quiet links: "How we know" and "Cooked it? Tell us".
- **Report** (`/<recipe>/report`): "Did you cook this recipe?" (Yes, or No, just trying it), then "Which step went wrong?", then a thank-you with the live report count. A test tap says "This is not counted."
- **How we know** (`/<recipe>/how-we-know`): what "could place" means, counts for every step, what cooks reported in our own words, links to the original comments, how AI sorted them, the limits and the live report count. The main button is "Back to the recipe".
- An unknown link says "We haven't read this one yet." A slow or lost connection gets a plain message.

Every recipe screen says "Sorted by AI, not checked by a person. It can make mistakes."

## Key features

- **Step to watch.** A step is shown only with at least 5 AI-reviewed mentions and at least 25% of the mentions that name a step. A recipe shows 0, 1 or 2, never a forced one.
- **Three numbers kept apart.** Comment counts, live reports and test taps are never added together.
- **Live reports.** One report per browser per step, enforced on the server, plus rate limits. Reports are shown as "not checked" and never change the step to watch.
- **Test taps.** "No, just trying it" leads to a test tap that shows up live and is marked as not counted.
- **No comment text in the browser.** The public functions return counts, our own summaries and links, never comment text, names or browser IDs.

## How it works

```
Srinivas runs the import (internal only)
  -> Convex internal action calls Firecrawl
  -> recipe comment pages, read slowly
  -> private comments table (text, date, link; no names)
  -> comments sorted by step with AI
  -> public tables: steps (our own summaries) and mentions (links only)
  -> React screens show the step to watch

A cook answers "Did you cook this recipe?" and picks a step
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
  - `recipes:list` returns each published recipe for the Home cards: name, step to watch with its warning line, step context (group, number, steps in the group, number of groups) and counts.
  - `recipes:page` returns the recipe facts, the steps as our own summaries, mention counts, which step to watch, and comment links for that step.
  - `taps:report` saves one report per browser per step (after "Yes").
  - `taps:testTap` saves a test tap (after "No, just trying it").
  - `taps:counts` returns live report and test tap totals, with no browser IDs.
- **Internal functions** for the Firecrawl import, the AI labels, seeding the page, editing a step's wording and clearing taps. Strangers cannot run them, so they cannot spend Firecrawl credits.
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

The import needs a Firecrawl key in the Convex deployment, set with `npx convex env set FIRECRAWL_API_KEY ...` and never committed. The recipe page data (steps and mention links) is loaded with the internal `recipes:seedPage` function. To change only a step's wording later, use `recipes:editStepText`: it patches the step in place, so step IDs and saved reports stay the same. Running `seedPage` again would recreate the steps with new IDs.

To deploy: `npx convex deploy -y`, then `npx @convex-dev/static-hosting upload --build --prod`.

## Limits

- Two recipes, from one site. We use only sites whose terms allow this kind of use, and that is one site so far.
- We also read two other recipes from the same site and did not publish them, because they did not pass our rule (keep a recipe only if at least 10 comments report a problem and at least one step has at least 5 AI-reviewed mentions and 25% of them). Tiramisu: 116 comments read, and an AI pass found only 7 that report a problem. Cream puffs: 113 comments read, but no step could reach 5 mentions (the most was 3). The rule was not loosened.
- Pavlova's step to watch rests on 8 problems we could place, a small number.
- Commenters are not a fair sample of all cooks. The counts show where people report trouble, not how often the recipe fails.
- The sorting is AI only. No person checked it, and it can make mistakes.
- Reports are not checked, and without accounts a determined person could fake some. One report per browser per step and the rate limits only reduce that.

## Source and credit

The recipe and all reader comments belong to [Natasha's Kitchen](https://natashaskitchen.com/). Thank you for the recipe and for allowing this use. Mind the Step shows only counts, short summaries in our own words and links back to the original comments. It never shows the site's instructions, photos or comments.

This project is noncommercial: no ads, no sign-up, no paid features, and the data is never sold or shared. If an author asks, we remove their recipe and delete its saved comments the same day.

## Design

The look (colours, type style, spacing) was inspired by [realfood.gov](https://realfood.gov). Mind the Step is not connected to realfood.gov or the US government. The font is Schibsted Grotesk (SIL Open Font License), served from this app. The food drawings are our own.

## License

See [LICENSE.txt](LICENSE.txt).
