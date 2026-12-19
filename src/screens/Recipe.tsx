import type { ReactNode } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { AI_LINE, lessSureLine, pageStepLabel, paths, sourceNameOf, useTitle, type Page } from "../lib";
import { Credit, DotCount, Drawing, MainOutLink, QuietLink, Screen, WarningBlock } from "../ui";
import { Loading, NotFound } from "./States";

// Loads a recipe page and shows Loading or Not found until it is there.
export function WithPage({ slug, what, children }: { slug: string; what: string; children: (page: Page) => ReactNode }) {
  const page = useQuery(api.recipes.page, { slug });
  if (page === undefined) return <Loading what={what} />;
  if (page === null) return <NotFound />;
  return <>{children(page)}</>;
}

// RECIPE. The step to watch, what goes wrong, and the count in plain words.
// The main button opens the recipe at Natasha's Kitchen.
export function Recipe({ slug }: { slug: string }) {
  return (
    <WithPage slug={slug} what="recipe">
      {(page) => <RecipeScreen slug={slug} page={page} />}
    </WithPage>
  );
}

function RecipeScreen({ slug, page }: { slug: string; page: Page }) {
  useTitle(page.title);
  const step = page.steps.find((s) => s.red);
  const source = sourceNameOf(page);
  const lessSure = lessSureLine(page.smallSample);
  return (
    <Screen
      back={{ to: paths.home, label: "All recipes" }}
      title={page.title}
      art={<Drawing slug={slug} />}
      bar={<MainOutLink href={page.sourceUrl}>Open the recipe at {source}</MainOutLink>}
      meta={
        <>
          <div className="bar-links">
            <QuietLink to={paths.how(slug)}>How we know</QuietLink>
            <QuietLink to={paths.report(slug)}>Cooked it? Tell us</QuietLink>
          </div>
          <Credit sourceUrl={page.sourceUrl} sourceName={source} />
        </>
      }
    >
      <div className="content">
        {step ? (
          <>
            <WarningBlock label={pageStepLabel(page, step)} name={step.name} warning={step.warning} />
            <DotCount total={page.mentionsNamingStep} here={step.mentions} />
            {lessSure && <p className="less-sure">{lessSure}</p>}
          </>
        ) : (
          <p className="count-line">No step stood out in the comments we read.</p>
        )}
        <p className="ai-note">{AI_LINE}</p>
      </div>
    </Screen>
  );
}
