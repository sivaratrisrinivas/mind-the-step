import { useRef, useState, type ReactNode } from "react";
import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import type { FunctionReturnType } from "convex/server";

type Page = NonNullable<FunctionReturnType<typeof api.recipes.page>>;
type Step = Page["steps"][number];

const SLUG = "raspberry-macarons";

const stepName = (s: Step) => `${s.group}, step ${s.number}: ${s.name}`;
const stepKey = (s: Step) => `${s.group}-${s.number}`;

function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function Logo() {
  // Three plain stair steps, the middle one red.
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <rect x="2" y="16" width="7" height="6" fill="var(--ink)" />
      <rect x="9" y="10" width="7" height="12" fill="var(--red)" />
      <rect x="16" y="4" width="6" height="18" fill="var(--ink)" />
    </svg>
  );
}

function WarnIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M12 2 1 21h22L12 2z" fill="currentColor" />
      <path d="M11 9h2v6h-2zm0 8h2v2h-2z" fill="var(--warn-mark)" />
    </svg>
  );
}

export default function App() {
  const page = useQuery(api.recipes.page, { slug: SLUG });
  const [open, setOpen] = useState<Set<string>>(new Set());
  const stepRefs = useRef(new Map<string, HTMLLIElement>());

  if (page === undefined) {
    return (
      <Shell>
        <p className="status">Loading the recipe…</p>
      </Shell>
    );
  }
  if (page === null) {
    return (
      <Shell>
        <p className="status">We haven't read this one yet.</p>
      </Shell>
    );
  }

  const redSteps = page.steps.filter((s) => s.red);
  const groups = [...new Set(page.steps.map((s) => s.group))];
  const source = page.sourceName ?? "the original site";

  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const openFromBanner = (s: Step) => {
    const key = stepKey(s);
    setOpen((prev) => new Set(prev).add(key));
    requestAnimationFrame(() => {
      const el = stepRefs.current.get(key);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
      el?.querySelector<HTMLButtonElement>("button.step-head")?.focus({ preventScroll: true });
    });
  };

  return (
    <Shell>
      <header className="recipe-head">
        <h1>{page.title}</h1>
        <p className="facts">
          {page.rating !== null && page.ratingCount !== null && (
            <>
              <span>
                <span aria-hidden="true">★ </span>
                {page.rating.toFixed(2)} from {page.ratingCount} ratings
                {page.ratingReadOn && <> (read {formatDate(page.ratingReadOn)})</>}
              </span>
            </>
          )}
          {page.commentsRead !== null && <span>from the {page.commentsRead} comments we read</span>}
        </p>
      </header>

      {redSteps.map((s) => (
        <button key={stepKey(s)} type="button" className="banner" onClick={() => openFromBanner(s)}>
          <span className="banner-kicker">
            <WarnIcon /> Mind this step
          </span>
          <span className="banner-step">{stepName(s)}</span>
          {page.commentsRead !== null && (
            <span className="banner-count">
              {s.mentions} of the {page.commentsRead} comments we read mention trouble here.
            </span>
          )}
          <span className="banner-cta">
            See what went wrong <span aria-hidden="true">↓</span>
          </span>
        </button>
      ))}

      <p className="ai-note">Sorted by AI, not checked by a person. It can make mistakes.</p>

      <section className="steps" aria-labelledby="steps-title">
        <h2 id="steps-title">All steps</h2>
        <p className="steps-intro">
          Short summaries in our own words. Small numbers are AI-reviewed comments that mention trouble
          at that step.
        </p>
        {groups.map((g) => (
          <div key={g} className="group">
            <h3>{g}</h3>
            <ol>
              {page.steps
                .filter((s) => s.group === g)
                .map((s) => {
                  const key = stepKey(s);
                  const ref = (el: HTMLLIElement | null) => {
                    if (el) stepRefs.current.set(key, el);
                    else stepRefs.current.delete(key);
                  };
                  if (!s.red) {
                    return (
                      <li key={key} ref={ref} className="step">
                        <div className="step-row">
                          <span className="step-text">
                            <span className="step-name">
                              {s.number}. {s.name}
                            </span>
                            <span className="step-summary">{s.summary}</span>
                          </span>
                          {s.mentions > 0 && (
                            <span
                              className="quiet-count"
                              title={`${s.mentions} AI-reviewed ${s.mentions === 1 ? "mention" : "mentions"}`}
                            >
                              {s.mentions} {s.mentions === 1 ? "mention" : "mentions"}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  }
                  const isOpen = open.has(key);
                  const panelId = `panel-${key}`;
                  return (
                    <li key={key} ref={ref} className={`step red${isOpen ? " open" : ""}`}>
                      <button
                        type="button"
                        className="step-head"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => toggle(key)}
                      >
                        <span className="step-text">
                          <span className="red-label">
                            <WarnIcon /> Mind this step
                          </span>
                          <span className="step-name">
                            {s.number}. {s.name}
                          </span>
                          <span className="step-summary">{s.summary}</span>
                        </span>
                        <span className="red-count">
                          {s.mentions}
                          <span className="sr-only"> AI-reviewed mentions</span>
                        </span>
                      </button>
                      {isOpen && (
                        <div id={panelId} className="red-panel">
                          {page.commentsRead !== null && (
                            <p className="red-share">
                              {s.mentions} of the {page.commentsRead} comments we read mention trouble here.
                              That is {s.mentions} of the {page.mentionsNamingStep} AI-reviewed mentions that
                              name a step.
                            </p>
                          )}
                          {s.commonMistake && (
                            <>
                              <h4>The common mistake</h4>
                              <p>{s.commonMistake}</p>
                            </>
                          )}
                          {s.reported.length > 0 && (
                            <>
                              <h4>What cooks reported</h4>
                              <ul className="reported">
                                {s.reported.map((r) => (
                                  <li key={r.text}>
                                    {r.text} <span className="times">({r.count})</span>
                                  </li>
                                ))}
                              </ul>
                            </>
                          )}
                          <h4>Read the original comments</h4>
                          <ul className="links">
                            {s.links.map((url, i) => (
                              <li key={url}>
                                <a href={url} target="_blank" rel="noopener noreferrer">
                                  Comment {i + 1}
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </li>
                  );
                })}
            </ol>
          </div>
        ))}
      </section>

      {/* Tap area ("Mine failed here", "Just trying it") arrives in Step 5. */}
      <section className="tap-slot" aria-hidden="true" />

      <footer className="credit">
        <p>
          Recipe by{" "}
          <a href={page.sourceUrl} target="_blank" rel="noopener noreferrer">
            {source}
          </a>
          . Step names and summaries are our own words: follow the{" "}
          <a href={page.sourceUrl} target="_blank" rel="noopener noreferrer">
            original recipe
          </a>{" "}
          when you cook.
        </p>
        <p>
          The counts come from public reader comments, sorted by AI and reviewed by a second AI. They show
          where people report trouble, not how often the recipe fails.
        </p>
      </footer>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="page">
      <div className="brand">
        <Logo /> Mind the Step
      </div>
      <main>{children}</main>
    </div>
  );
}
