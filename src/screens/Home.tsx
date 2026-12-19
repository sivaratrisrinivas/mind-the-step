import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { AI_LINE, lessSureLine, stepLabel, useTitle } from "../lib";
import { RecipeCard, Screen } from "../ui";
import { Loading } from "./States";

// HOME. The two recipe cards are the only choice. Each card already shows its
// step to watch and what goes wrong.
export function Home() {
  useTitle(null);
  const list = useQuery(api.recipes.list);
  if (list === undefined) return <Loading what="recipes" />;
  return (
    <Screen
      title="See where recipes go wrong, before you start."
      lead="We read what home cooks said went wrong. Pick a recipe."
      after={
        <p className="footer-note">
          From reader comments on{" "}
          <a href="https://natashaskitchen.com/" target="_blank" rel="noopener noreferrer">
            Natasha's Kitchen
          </a>
          . {AI_LINE}
        </p>
      }
    >
      <ul className="cards">
        {list.map((r) => {
          const step = r.redSteps[0];
          if (!step) return null;
          return (
            <li key={r.slug}>
              <RecipeCard
                slug={r.slug}
                title={r.title}
                stepLabel={stepLabel(step.group, step.number, r.groupCount, step.stepsInGroup)}
                stepName={step.name}
                warning={step.warning}
                lessSure={lessSureLine(r.smallSample)}
              />
            </li>
          );
        })}
      </ul>
    </Screen>
  );
}
