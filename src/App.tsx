import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import type { FunctionReturnType } from "convex/server";

type Page = NonNullable<FunctionReturnType<typeof api.recipes.page>>;
type Step = Page["steps"][number];

// The plain home link opens this recipe.
const HOME_SLUG = "raspberry-macarons";
const SITE_TITLE = "Mind the Step: see where recipes go wrong";

// Each recipe has its own link: /pavlova, /raspberry-macarons. "/" opens the
// home recipe. Static hosting serves index.html for these paths, so they work
// when opened directly and after a refresh.
function slugFromPath(path: string) {
  const slug = decodeURIComponent(path).replace(/^\/+|\/+$/g, "");
  return slug === "" || slug === "index.html" ? HOME_SLUG : slug;
}

function useSlug() {
  const [slug, setSlug] = useState(() => slugFromPath(window.location.pathname));
  useEffect(() => {
    const onPop = () => setSlug(slugFromPath(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const go = (to: string) => {
    if (to !== window.location.pathname) window.history.pushState(null, "", to);
    setSlug(slugFromPath(to));
    window.scrollTo(0, 0);
  };
  return [slug, go] as const;
}

// A normal link that opens a recipe without reloading the page. Ctrl-click,
// middle-click and "open in new tab" still work.
function RecipeLink({ to, go, children }: { to: string; go: (to: string) => void; children: ReactNode }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go(to);
  };
  return (
    <a href={to} onClick={onClick}>
      {children}
    </a>
  );
}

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

// True once `waiting` has stayed true for `ms`, to explain a slow or lost
// connection. Convex keeps retrying on its own.
function useTakingLong(waiting: boolean, ms = 8000) {
  const [long, setLong] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => setLong(true), ms);
    return () => {
      clearTimeout(id);
      setLong(false);
    };
  }, [waiting, ms]);
  return waiting && long;
}

export default function App() {
  const [slug, go] = useSlug();
  // A new key for each recipe, so its step menu, open steps and messages
  // start fresh.
  return <RecipePage key={slug} slug={slug} go={go} />;
}

function RecipePage({ slug, go }: { slug: string; go: (to: string) => void }) {
  const page = useQuery(api.recipes.page, { slug });
  const [open, setOpen] = useState<Set<string>>(new Set());
  const stepRefs = useRef(new Map<string, HTMLLIElement>());
  const title = page ? page.title : null;
  const slow = useTakingLong(page === undefined);
  useEffect(() => {
    document.title = title === null || slug === HOME_SLUG ? SITE_TITLE : `${title} | ${SITE_TITLE}`;
  }, [title, slug]);

  if (page === undefined) {
    return (
      <Shell go={go}>
        <p className="status" role="status">
          Loading the recipe…
          {slow && <> This is taking longer than usual. Check your connection: the page will load by itself when it can.</>}
        </p>
      </Shell>
    );
  }
  if (page === null) {
    return (
      <Shell go={go}>
        <div className="unknown">
          <p className="status">We haven't read this one yet. Try one of these.</p>
          <OtherRecipes slug={slug} go={go} />
          <p>
            <RecipeLink to="/" go={go}>
              Go to the home page
            </RecipeLink>
          </p>
        </div>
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
    <Shell go={go}>
      <header className="recipe-head">
        <h1>{page.title}</h1>
        <div className="facts">
          {page.rating !== null && page.ratingCount !== null && (
            <p>
              <span aria-hidden="true">★ </span>
              {page.rating.toFixed(2)} from {page.ratingCount} ratings on {source}
              {page.ratingReadOn && <> (read {formatDate(page.ratingReadOn)})</>}
            </p>
          )}
          {page.commentsRead !== null && <p>We read {page.commentsRead} of the reader comments</p>}
        </div>
      </header>

      {redSteps.map((s) => (
        <button key={stepKey(s)} type="button" className="banner" onClick={() => openFromBanner(s)}>
          <span className="banner-kicker">
            <WarnIcon /> Mind this step
          </span>
          <span className="banner-step">{stepName(s)}</span>
          {s.warning && <span className="banner-warning">{s.warning}</span>}
          <span className="banner-count">
            {s.mentions} of the {page.mentionsNamingStep} problems readers linked to a step happened here.
            {page.smallSample && <> <span className="small-sample">Small sample</span></>}
          </span>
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
                              <h4>What goes wrong</h4>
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

      <TapArea slug={slug} steps={page.steps} />

      <OtherRecipes slug={slug} go={go} heading />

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
          The counts come from public reader comments. Comments were sorted by AI and compared with a second,
          separate AI sort. A third AI settled disagreements, and a fourth reviewed every comment naming a step;
          doubtful ones were left out. No person checked them. They show where people report trouble, not how
          often the recipe fails.
        </p>
      </footer>
    </Shell>
  );
}

// A random ID kept in this browser, so the server can allow one report per
// browser per step. It says nothing about the person.
function browserId() {
  const KEY = "mind-the-step-browser";
  let id = localStorage.getItem(KEY);
  if (!id || !/^[A-Za-z0-9-]{16,64}$/.test(id)) {
    id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
  }
  return id;
}

function dateTimeOf(ms: number) {
  return new Date(ms).toLocaleString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function TapArea({ slug, steps }: { slug: string; steps: Step[] }) {
  const counts = useQuery(api.taps.counts, { slug });
  const report = useMutation(api.taps.report);
  const testTap = useMutation(api.taps.testTap);
  const firstRed = steps.find((s) => s.red) ?? steps[0];
  const [stepId, setStepId] = useState(firstRed?.id);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const tapSlow = useTakingLong(busy);
  // The test tap line stays hidden until this visitor taps "Just trying it",
  // or a test tap newer than the one seen on arrival comes in.
  const [seenOnArrival, setSeenOnArrival] = useState<number | null | undefined>(undefined);
  const [triedIt, setTriedIt] = useState(false);
  if (counts !== undefined && seenOnArrival === undefined) {
    setSeenOnArrival(counts?.lastTestTap?.at ?? null);
  }

  if (!stepId) return null;
  const lastTest = counts?.lastTestTap ?? null;
  const showTestLine =
    lastTest !== null &&
    (triedIt || (seenOnArrival !== undefined && (seenOnArrival === null || lastTest.at > seenOnArrival)));
  const byId = new Map(steps.map((s) => [s.id as string, s]));

  const run = async (kind: "report" | "test") => {
    setBusy(true);
    setMessage(null);
    try {
      const args = { stepId, browserId: browserId() };
      const result = kind === "report" ? await report(args) : await testTap(args);
      if (result === "rateLimited") setMessage("Too many taps from this browser. Please try again later.");
      else if (result === "alreadyReported") setMessage("You have already reported this step from this browser.");
      else if (kind === "report") setMessage("Thank you. Your report is in.");
      else {
        setTriedIt(true);
        setMessage("Test tap sent. It is not counted.");
      }
    } catch {
      setMessage("That did not work. Please try again.");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <section className="taps" aria-labelledby="taps-title">
      <h2 id="taps-title">Cooked this? Tell us where it failed</h2>
      <p className="taps-intro">
        Live reports from cooks are kept apart from the comment counts above. They never change which step is
        red.
      </p>
      <label className="taps-label" htmlFor="tap-step">
        Which step went wrong?
      </label>
      <select
        id="tap-step"
        className="taps-select"
        value={stepId}
        onChange={(e) => {
          setStepId(e.target.value as Step["id"]);
          setConfirming(false);
          setMessage(null);
        }}
      >
        {steps.map((s) => (
          <option key={s.id} value={s.id}>
            {stepName(s)}
          </option>
        ))}
      </select>

      {confirming ? (
        <div className="confirm" role="group" aria-labelledby="confirm-q">
          <p id="confirm-q" className="confirm-q">
            Did you cook this recipe?
          </p>
          <div className="tap-buttons">
            <button type="button" className="btn primary" disabled={busy} onClick={() => void run("report")}>
              Yes, I cooked it
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => setConfirming(false)}>
              No
            </button>
          </div>
        </div>
      ) : (
        <div className="tap-buttons">
          <button
            type="button"
            className="btn primary"
            disabled={busy}
            onClick={() => {
              setMessage(null);
              setConfirming(true);
            }}
          >
            Mine failed here
          </button>
          <button type="button" className="btn" disabled={busy} onClick={() => void run("test")}>
            Just trying it
          </button>
        </div>
      )}
      <p className="tap-message" role="status">
        {tapSlow ? "Waiting for a connection. Your tap will be sent when it comes back." : message}
      </p>

      <div className="live" aria-live="polite">
        {counts === undefined ? (
          <p>Loading live reports…</p>
        ) : counts === null || counts.reports === 0 ? (
          <p>
            <strong>No reports yet.</strong> Live reports have just opened. Cooked this? Be the first.
          </p>
        ) : (
          <>
            <p>
              <strong>
                {counts.reports} {counts.reports === 1 ? "report" : "reports"}, not checked.
              </strong>
            </p>
            <ul className="live-steps">
              {counts.byStep.map((b) => {
                const s = byId.get(b.stepId);
                return s ? (
                  <li key={b.stepId}>
                    {stepName(s)}: {b.reports}
                  </li>
                ) : null;
              })}
            </ul>
          </>
        )}
        {counts && lastTest && showTestLine && (
          <p className="test-line">
            Test tap. Not counted. Latest: {byId.get(lastTest.stepId) ? stepName(byId.get(lastTest.stepId)!) : "a step"}
            , {dateTimeOf(lastTest.at)} ({counts.testTaps} test {counts.testTaps === 1 ? "tap" : "taps"} so far).
          </p>
        )}
      </div>
    </section>
  );
}

// The other published recipes, each with its red step.
function OtherRecipes({ slug, go, heading = false }: { slug: string; go: (to: string) => void; heading?: boolean }) {
  const list = useQuery(api.recipes.list);
  const others = (list ?? []).filter((r) => r.slug !== slug);
  if (others.length === 0) return null;
  const items = (
    <ul className="other-list">
      {others.map((r) => (
        <li key={r.slug}>
          <RecipeLink to={`/${r.slug}`} go={go}>
            {r.title}
          </RecipeLink>
          {r.redSteps.map((s) => (
            <span key={`${s.group}-${s.number}`} className="other-red">
              <WarnIcon /> {s.group}, step {s.number}: {s.name}
            </span>
          ))}
        </li>
      ))}
    </ul>
  );
  if (!heading) return items;
  return (
    <section className="others" aria-labelledby="others-title">
      <h2 id="others-title">Other recipes we read</h2>
      {items}
    </section>
  );
}

function Shell({ go, children }: { go: (to: string) => void; children: ReactNode }) {
  return (
    <div className="page">
      <div className="brand">
        <RecipeLink to="/" go={go}>
          <Logo /> Mind the Step
        </RecipeLink>
      </div>
      <p className="tagline">See where recipes go wrong, before you start.</p>
      <main>{children}</main>
    </div>
  );
}
