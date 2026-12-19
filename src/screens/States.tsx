import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { paths, useTakingLong, useTitle } from "../lib";
import { MainLink, Message, QuietLink, Screen } from "../ui";

// Loading. After 8 seconds without data, it says the connection may be lost.
// Convex keeps trying and the screen fills in by itself.
export function Loading({ what }: { what: string }) {
  const slow = useTakingLong(true);
  return (
    <Screen title={slow ? "No connection" : "Loading…"} loading>
      <div className="content state" aria-busy={!slow}>
        {slow ? (
          <Message kind="problem" title="We can't reach the server.">
            <p>Check your connection. The {what} will load by itself when it can.</p>
          </Message>
        ) : (
          <>
            <p role="status">Loading the {what}…</p>
            <div className="skeleton" />
          </>
        )}
      </div>
    </Screen>
  );
}

// An unknown link, or a recipe we have not read.
export function NotFound() {
  useTitle("Recipe not found");
  const list = useQuery(api.recipes.list);
  return (
    <Screen title="We haven't read this one yet." lead="Try one of the recipes we read.">
      <div className="content state">
        {list === undefined ? (
          <p role="status">Loading the recipes…</p>
        ) : (
          <ul>
            {list.map((r) => (
              <li key={r.slug}>
                <QuietLink to={paths.recipe(r.slug)}>{r.title}</QuietLink>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="bar">
        <MainLink to={paths.home}>See the recipes we read</MainLink>
        <div className="bar-meta" />
      </div>
    </Screen>
  );
}
