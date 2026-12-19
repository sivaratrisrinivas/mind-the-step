import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { browserId, paths, sourceNameOf, useTakingLong, useTitle, type Page, type Step } from "../lib";
import { Credit, Drawing, MainLink, Message, QuietLink, Screen, StepChoice } from "../ui";
import { WithPage } from "./Recipe";

type Mode = "real" | "test";
type Outcome = "saved" | "alreadyReported" | "rateLimited";
type Phase = { at: "ask" } | { at: "choose"; mode: Mode } | { at: "done"; mode: Mode; step: Step; outcome: Outcome };

// REPORT. "Did you cook this recipe?", then "Which step went wrong?", then a
// thank-you with the live count. "No, just trying it" follows the same steps
// but sends only a test tap, which is never counted.
export function Report({ slug }: { slug: string }) {
  return (
    <WithPage slug={slug} what="recipe">
      {(page) => <ReportFlow slug={slug} page={page} />}
    </WithPage>
  );
}

function ReportFlow({ slug, page }: { slug: string; page: Page }) {
  const [phase, setPhase] = useState<Phase>({ at: "ask" });
  useTitle(`Report a problem: ${page.title}`);
  // Each new step of the report moves focus to its heading and to the top.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [phase.at]);
  if (phase.at === "ask") return <Ask slug={slug} page={page} onAnswer={(mode) => setPhase({ at: "choose", mode })} />;
  if (phase.at === "choose")
    return (
      <Choose
        page={page}
        mode={phase.mode}
        onBack={() => setPhase({ at: "ask" })}
        onDone={(step, outcome) => setPhase({ at: "done", mode: phase.mode, step, outcome })}
      />
    );
  return <Done slug={slug} page={page} mode={phase.mode} step={phase.step} outcome={phase.outcome} />;
}

function Meta({ page }: { page: Page }) {
  return <Credit sourceUrl={page.sourceUrl} sourceName={sourceNameOf(page)} />;
}

function Ask({ slug, page, onAnswer }: { slug: string; page: Page; onAnswer: (mode: Mode) => void }) {
  return (
    <Screen
      back={{ to: paths.recipe(slug), label: "Back to the recipe" }}
      kicker={page.title}
      title="Did you cook this recipe?"
      bar={
        <>
          <button type="button" className="btn outline" onClick={() => onAnswer("test")}>
            No, just trying it
          </button>
          <button type="button" className="btn" onClick={() => onAnswer("real")}>
            Yes
          </button>
        </>
      }
      meta={<Meta page={page} />}
    >
      <div className="content">
        <p className="count-line">Only cooks who made it are counted. Next, you pick the step that went wrong.</p>
        <p className="ai-note">No sign-up and no names.</p>
        <div className="report-art">
          <Drawing slug={slug} />
        </div>
      </div>
    </Screen>
  );
}

function Choose({
  page,
  mode,
  onBack,
  onDone,
}: {
  page: Page;
  mode: Mode;
  onBack: () => void;
  onDone: (step: Step, outcome: Outcome) => void;
}) {
  const report = useMutation(api.taps.report);
  const testTap = useMutation(api.taps.testTap);
  const [sending, setSending] = useState<Id<"steps"> | null>(null);
  const [failed, setFailed] = useState(false);
  const slow = useTakingLong(sending !== null);
  const groups = [...new Set(page.steps.map((s) => s.group))];

  const choose = async (step: Step) => {
    setSending(step.id);
    setFailed(false);
    try {
      const args = { stepId: step.id, browserId: browserId() };
      const outcome = mode === "real" ? await report(args) : await testTap(args);
      onDone(step, outcome);
    } catch {
      setFailed(true);
      setSending(null);
    }
  };

  return (
    <Screen
      back={{ onClick: onBack, label: "Back" }}
      kicker={page.title}
      title="Which step went wrong?"
      after={
        <div className="footer-note">
          <Meta page={page} />
        </div>
      }
    >
      <div className="content">
        {mode === "test" ? (
          <Message kind="test" title="Test only. This tap is not counted.">
            <p>Tap any step to see what happens.</p>
          </Message>
        ) : (
          <p className="count-line">Tap the step where it went wrong. That sends your report.</p>
        )}
        {failed && (
          <Message kind="problem" title="That did not work.">
            <p>Nothing was sent. Please try again.</p>
          </Message>
        )}
        {slow && (
          <Message kind="info" title="Waiting for a connection.">
            <p>Your tap will be sent when it comes back.</p>
          </Message>
        )}
        {groups.map((g) => (
          <section key={g} className="step-group" aria-label={g}>
            {groups.length > 1 && <h2>{g}</h2>}
            <ul className="step-group">
              {page.steps
                .filter((s) => s.group === g)
                .map((s) => (
                  <li key={s.id}>
                    <StepChoice
                      number={s.number}
                      name={s.name}
                      note={sending === s.id ? "Sending…" : undefined}
                      disabled={sending !== null}
                      onChoose={() => void choose(s)}
                    />
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </Screen>
  );
}

function Done({ slug, page, mode, step, outcome }: { slug: string; page: Page; mode: Mode; step: Step; outcome: Outcome }) {
  const counts = useQuery(api.taps.counts, { slug });
  const stepLabel = `step ${step.number}: ${step.name}`;
  const title =
    outcome === "rateLimited"
      ? "Too many taps"
      : outcome === "alreadyReported"
        ? "Already reported"
        : mode === "test"
          ? "Test tap sent"
          : "Thank you";
  const total = counts?.reports ?? null;
  const atStep = counts?.byStep.find((b) => b.stepId === step.id)?.reports ?? 0;

  return (
    <Screen
      back={{ to: paths.recipe(slug), label: "Back to the recipe" }}
      kicker={page.title}
      title={title}
      bar={<MainLink to={paths.recipe(slug)}>Back to the recipe</MainLink>}
      meta={
        <>
          <div className="bar-links">
            <QuietLink to={paths.how(slug)}>How we know</QuietLink>
          </div>
          <Meta page={page} />
        </>
      }
    >
      <div className="content">
        {outcome === "rateLimited" ? (
          <Message kind="problem" title="Nothing was sent.">
            <p>Too many taps from this browser. Please wait a few minutes and try again.</p>
          </Message>
        ) : outcome === "alreadyReported" ? (
          <Message kind="info" title={`You already reported ${stepLabel}.`}>
            <p>Each browser counts once for each step.</p>
          </Message>
        ) : mode === "test" ? (
          <Message kind="test" title="This is not counted.">
            <p>You tapped {stepLabel}. Test taps never change any count.</p>
          </Message>
        ) : (
          <Message kind="success" title="Your report is in.">
            <p>You chose {stepLabel}.</p>
          </Message>
        )}

        <div className="live" aria-live="polite">
          <span className="live-number">{total ?? "…"}</span>
          <span>
            {total === null
              ? "Loading live reports…"
              : `${total === 1 ? "report" : "reports"} from cooks on this recipe so far. ${atStep} of them at step ${step.number}.`}
          </span>
        </div>
        <p className="ai-note">
          Live reports are kept apart from the comment counts. They never change the step to watch.
        </p>
      </div>
    </Screen>
  );
}
