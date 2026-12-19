import type { MouseEvent, ReactNode } from "react";
import { go } from "./lib";

// A normal link that changes screen without reloading. Ctrl-click,
// middle-click and "open in new tab" still work.
export function Link({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go(to);
  };
  return (
    <a href={to} className={className} onClick={onClick}>
      {children}
    </a>
  );
}
