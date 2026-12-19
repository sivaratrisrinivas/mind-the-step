import type { FunctionReturnType } from "convex/server";
import type { api } from "../convex/_generated/api";
import { useEffect, useState } from "react";

// Every screen has its own link, so it works after a refresh: static hosting
// serves index.html for any path without a file extension.
//   /                       Home
//   /<recipe>               Recipe
//   /<recipe>/report        Report
//   /<recipe>/how-we-know   How we know
export type Route =
  | { screen: "home" }
  | { screen: "recipe"; slug: string }
  | { screen: "report"; slug: string }
  | { screen: "how"; slug: string }
  | { screen: "notFound" };

export function parsePath(path: string): Route {
  let decoded: string;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    return { screen: "notFound" };
  }
  const parts = decoded.split("/").filter(Boolean);
  if (parts.length === 0 || (parts.length === 1 && parts[0] === "index.html")) return { screen: "home" };
  const [slug, sub] = parts;
  if (!/^[a-z0-9-]{1,80}$/.test(slug) || parts.length > 2) return { screen: "notFound" };
  if (sub === undefined) return { screen: "recipe", slug };
  if (sub === "report") return { screen: "report", slug };
  if (sub === "how-we-know") return { screen: "how", slug };
  return { screen: "notFound" };
}

export const paths = {
  home: "/",
  recipe: (slug: string) => `/${slug}`,
  report: (slug: string) => `/${slug}/report`,
  how: (slug: string) => `/${slug}/how-we-know`,
};

let navigate: (to: string) => void = (to) => {
  window.location.assign(to);
};

let focusPending = false;

// Called by each finished screen (not Loading) when it appears: after a
// screen change, focus goes to its heading.
export function takeFocus(h1: HTMLElement | null) {
  if (!focusPending || !h1) return;
  focusPending = false;
  h1.focus({ preventScroll: true });
}

export function useRoute() {
  const [path, setPath] = useState(() => window.location.pathname);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    navigate = (to: string) => {
      if (to !== window.location.pathname) window.history.pushState(null, "", to);
      setPath(to);
      window.scrollTo(0, 0);
      // The next finished screen moves focus to its heading, for keyboard and
      // screen reader users (see takeFocus).
      focusPending = true;
    };
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return path;
}

export function go(to: string) {
  navigate(to);
}


export const AI_LINE = "Sorted by AI, not checked by a person. It can make mistakes.";
export const SITE_TITLE = "Mind the Step: see where recipes go wrong";

export function useTitle(title: string | null) {
  useEffect(() => {
    document.title = title ? `${title} | Mind the Step` : SITE_TITLE;
  }, [title]);
}

// True once `waiting` has stayed true for `ms`, to explain a slow or lost
// connection. Convex keeps retrying on its own.
export function useTakingLong(waiting: boolean, ms = 8000) {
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

// The plain warning shown when few comments named a step (pavlova).
export function lessSureLine(smallSample: boolean) {
  return smallSample ? "That is a small number, so we are less sure." : null;
}

// A step number with context: "Cookies, step 6" when the recipe has more than
// one group of steps, "Step 1 of 6" when it has one.
export function stepLabel(group: string, number: number, groupCount: number, stepsInGroup: number) {
  return groupCount > 1 ? `${group}, step ${number}` : `Step ${number} of ${stepsInGroup}`;
}

export function pageStepLabel(page: Page, step: Step) {
  const groups = new Set(page.steps.map((s) => s.group)).size;
  const inGroup = page.steps.filter((s) => s.group === step.group).length;
  return stepLabel(step.group, step.number, groups, inGroup);
}


export type Page = NonNullable<FunctionReturnType<typeof api.recipes.page>>;
export type Step = Page["steps"][number];

export const sourceNameOf = (page: Page) => page.sourceName ?? "the original site";

// A random ID kept in this browser, so the server can allow one report per
// browser per step. It says nothing about the person and is never shown.
export function browserId() {
  const KEY = "mind-the-step-browser";
  let id = localStorage.getItem(KEY);
  if (!id || !/^[A-Za-z0-9-]{16,64}$/.test(id)) {
    id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
  }
  return id;
}
