import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { AI_LINE, lessSureLine, pageStepLabel, paths, sourceNameOf, useTitle, type Page } from "../lib";
import { Credit, MainLink, Screen } from "../ui";
import { WithPage } from "./Recipe";

function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

// HOW WE KNOW. Counts for every step, what cooks reported, links to the
// original comments, how AI sorted them, the limits, and the live report count.
export function HowWeKnow({ slug }: { slug: string }) {
  return (
    <WithPage slug={slug} what="recipe">
      {(page) => <HowScreen slug={slug} page={page} />}
    </WithPage>
  );
}

function HowScreen({ slug, page }: { slug: string; page: Page }) {
  useTitle(`How we know: ${page.title}`);
  const counts = useQuery(api.taps.counts, { slug });
  const source = sourceNameOf(page);
  const watch = page.steps.find((s) => s.red);
  const groups = [...new Set(page.steps.map((s) => s.group))];
  const lessSure = lessSureLine(page.smallSample);

  return (
    <Screen
      back={{ to: paths.recipe(slug), label: "Back to the recipe" }}
      kicker={page.title}
      title="How we know"
      bar={<MainLink to={paths.recipe(slug)}>Back to the recipe</MainLink>}
      meta={<Credit sourceUrl={page.sourceUrl} sourceName={source} />}
    >
      <div className="content">
        <section className="section" aria-labelledby="h-steps">
          <h2 id="h-steps">Problems by step</h2>
          <p>
            We could place {page.mentionsNamingStep} problems: the comment named the step where it went wrong.
            Comments that did not name a step are not counted here. This is how many happened at each step.
          </p>
          {groups.map((g) => (
            <div key={g}>
              {groups.length > 1 && <h3 className="kicker" style={{ color: "var(--color-ink-soft)" }}>{g}</h3>}
              <ol className="step-counts">
                {page.steps
                  .filter((s) => s.group === g)
                  .map((s) => (
                    <li key={s.id} className={s.red ? "watch-row" : undefined}>
                      <span>
                        {s.number}. {s.name}
                        {s.red && <span className="tag">STEP TO WATCH</span>}
                      </span>
                      <span className="num">{s.mentions}</span>
                    </li>
                  ))}
              </ol>
            </div>
          ))}
          {lessSure && <p className="less-sure">{lessSure}</p>}
        </section>

        {watch && watch.reported.length > 0 && (
          <section className="section" aria-labelledby="h-reported">
            <h2 id="h-reported">What cooks reported at {pageStepLabel(page, watch).replace(/^Step/, "step")}</h2>
            <p className="ai-note">In our own words, with how many comments said it.</p>
            <ul className="plain-list">
              {watch.reported.map((r) => (
                <li key={r.text}>
                  {r.text} ({r.count})
                </li>
              ))}
            </ul>
          </section>
        )}

        {watch && watch.links.length > 0 && (
          <section className="section" aria-labelledby="h-links">
            <h2 id="h-links">Read the original comments</h2>
            <ul className="link-list">
              {watch.links.map((url, i) => (
                <li key={url}>
                  <a className="quiet" href={url} target="_blank" rel="noopener noreferrer">
                    Comment {i + 1}
                    <span className="sr-only"> (opens on {source} in a new tab)</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="section" aria-labelledby="h-ai">
          <h2 id="h-ai">How AI sorted them</h2>
          <p>
            We read {page.commentsRead ?? "the"} public reader comments on {source}. AI sorted each problem by the
            step the cook blamed. A second, separate AI sort was compared with it, a third AI settled
            disagreements, and a fourth reviewed every comment that named a step. Doubtful ones were left out.
          </p>
          <p className="less-sure">{AI_LINE}</p>
        </section>

        <section className="section" aria-labelledby="h-limits">
          <h2 id="h-limits">Limits</h2>
          <ul className="plain-list">
            <li>The counts show where people report trouble, not how often the recipe fails.</li>
            <li>We never saved names, so one reader could have written more than one comment.</li>
            {page.rating !== null && page.ratingCount !== null && (
              <li>
                The recipe is rated {page.rating.toFixed(2)} from {page.ratingCount} ratings on {source}
                {page.ratingReadOn && <> (read {formatDate(page.ratingReadOn)})</>}.
              </li>
            )}
          </ul>
        </section>

        <section className="section" aria-labelledby="h-live">
          <h2 id="h-live">Live reports from cooks</h2>
          <div className="live" aria-live="polite">
            <span className="live-number">{counts ? counts.reports : "…"}</span>
            <span>
              {counts === undefined
                ? "Loading live reports…"
                : `${counts?.reports === 1 ? "report" : "reports"} so far. Not checked.`}
            </span>
          </div>
          {counts && counts.testTaps > 0 && (
            <p className="ai-note">
              Plus {counts.testTaps} test {counts.testTaps === 1 ? "tap, which is" : "taps, which are"} not counted.
            </p>
          )}
          <p className="ai-note">
            Kept apart from the comment counts above. Reports never change the step to watch.
          </p>
        </section>
      </div>
    </Screen>
  );
}
