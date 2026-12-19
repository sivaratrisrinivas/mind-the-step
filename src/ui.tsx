// Shared parts: main button, quiet link, recipe card, warning block, dot
// count, step choice, messages, the screen frame, and our own drawings.
import { useEffect, useRef, type ReactNode } from "react";
import { paths, takeFocus } from "./lib";
import { Link } from "./router";

// ---------- Icons ----------

export function StairIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M3 21v-5h5v-5h5V6h5V2h3" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
    </svg>
  );
}

export function WarnIcon({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M12 2 1 21h22L12 2z" fill="currentColor" />
      <path d="M11 9h2v6h-2zm0 8h2v2h-2z" fill="#fff" />
    </svg>
  );
}

function TickIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="currentColor" />
      <path d="m7 12.5 3.2 3.2L17 9" fill="none" stroke="var(--color-green)" strokeWidth="2.4" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="currentColor" />
      <path d="M11 10h2v7h-2zm0-4h2v2h-2z" fill="var(--color-yellow)" />
    </svg>
  );
}

function Arrow() {
  return <span aria-hidden="true">→</span>;
}

// ---------- Screen frame ----------

// The dark top panel (on a laptop, the left half), the content, and the main
// action bar. `bar` holds the main button; `meta` is the line below it.
export function Screen({
  back,
  kicker,
  title,
  lead,
  art,
  children,
  bar,
  meta,
  after,
  loading = false,
}: {
  back?: { to: string; label: string } | { onClick: () => void; label: string };
  kicker?: string;
  title: string;
  lead?: ReactNode;
  art?: ReactNode;
  children?: ReactNode;
  bar?: ReactNode;
  meta?: ReactNode;
  after?: ReactNode;
  loading?: boolean;
}) {
  const h1 = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!loading) takeFocus(h1.current);
  }, [loading]);
  return (
    <div className="screen">
      <header className="top">
        <div className="top-row">
          {back && "to" in back ? (
            <Link to={back.to} className="quiet">
              <span aria-hidden="true">←&nbsp;</span>
              {back.label}
            </Link>
          ) : back ? (
            <button type="button" className="quiet" onClick={back.onClick}>
              <span aria-hidden="true">←&nbsp;</span>
              {back.label}
            </button>
          ) : (
            <Link to={paths.home} className="brand">
              <StairIcon /> Mind the Step
            </Link>
          )}
        </div>
        {kicker && <p className="kicker">{kicker}</p>}
        <h1 ref={h1} tabIndex={-1}>
          {title}
        </h1>
        {lead && <p className="lead">{lead}</p>}
        {art && <div className="top-art">{art}</div>}
      </header>
      <main className="body">
        {children}
        {bar !== undefined && (
          <div className="bar">
            {bar}
            <div className="bar-meta">{meta}</div>
          </div>
        )}
        {after}
      </main>
    </div>
  );
}

// ---------- Main button and quiet link ----------

export function MainLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="btn">
      {children}
    </Link>
  );
}

export function MainOutLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="btn" href={href} target="_blank" rel="noopener noreferrer">
      {children} <span aria-hidden="true">↗</span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

export function QuietLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="quiet">
      {children}
    </Link>
  );
}

export function Credit({ sourceUrl, sourceName }: { sourceUrl: string; sourceName: string }) {
  return (
    <p className="credit">
      Recipe and comments by{" "}
      <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
        {sourceName}
      </a>
    </p>
  );
}

// ---------- Recipe card ----------

export function RecipeCard({
  slug,
  title,
  stepLabel,
  stepName,
  warning,
  lessSure,
}: {
  slug: string;
  title: string;
  stepLabel: string;
  stepName: string;
  warning: string | null;
  lessSure: string | null;
}) {
  return (
    <Link to={paths.recipe(slug)} className="card">
      <h2 className="card-title">{title}</h2>
      <div className="card-text">
        <WatchLine label={stepLabel} name={stepName} />
        {warning && <p className="card-warning">{warning}</p>}
        {lessSure && <p className="choice-note">{lessSure}</p>}
      </div>
      <div className="card-art">
        <Drawing slug={slug} />
      </div>
      <span className="card-go">
        See this recipe <Arrow />
      </span>
    </Link>
  );
}

// label is "Cookies, step 6" or "Step 1 of 6".
export function WatchLine({ label, name }: { label: string; name: string }) {
  const lower = label.charAt(0).toLowerCase() + label.slice(1);
  return (
    <span className="watch">
      <WarnIcon /> Watch {label.startsWith("Step") ? lower : label}: {name}
    </span>
  );
}

// ---------- Warning block and dot count ----------

export function WarningBlock({ label, name, warning }: { label: string; name: string; warning: string | null }) {
  return (
    <section className="warning-block" aria-label="Step to watch">
      <p className="warning-kicker">
        <WarnIcon /> Watch out
      </p>
      <p className="warning-step">
        {label}: {name}
      </p>
      {warning && <p className="warning-line">{warning}</p>}
    </section>
  );
}

export function DotCount({ total, here }: { total: number; here: number }) {
  return (
    <div>
      <div className="dots" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`dot${i < here ? " on" : ""}`} />
        ))}
      </div>
      <p className="count-line" style={{ marginTop: "var(--space-3)" }}>
        Of {total} problems we could place, <strong>{here} were here.</strong>
      </p>
    </div>
  );
}

// ---------- Step choice ----------

export function StepChoice({
  number,
  name,
  note,
  disabled,
  onChoose,
}: {
  number: number;
  name: string;
  note?: string;
  disabled: boolean;
  onChoose: () => void;
}) {
  return (
    <button type="button" className="choice" disabled={disabled} onClick={onChoose}>
      <span className="choice-num">{number}</span>
      <span>{name}</span>
      {note && <span className="choice-note">{note}</span>}
    </button>
  );
}

// ---------- Messages ----------

export function Message({
  kind,
  title,
  children,
}: {
  kind: "success" | "test" | "problem" | "info";
  title: string;
  children?: ReactNode;
}) {
  const icon =
    kind === "success" ? <TickIcon /> : kind === "problem" ? <WarnIcon size={22} /> : <InfoIcon />;
  return (
    <div className={`msg ${kind}`} role={kind === "problem" ? "alert" : "status"}>
      {icon}
      <div>
        <strong>{title}</strong>
        {children}
      </div>
    </div>
  );
}

// ---------- Drawings (our own) ----------

export function Drawing({ slug }: { slug: string }) {
  if (slug === "pavlova") return <PavlovaArt />;
  if (slug === "raspberry-macarons") return <MacaronArt />;
  return null;
}

export function MacaronArt() {
  return (
    <svg className="art" viewBox="0 0 200 150" aria-hidden="true">
      <ellipse cx="100" cy="136" rx="78" ry="9" fill="rgb(17 0 0 / .12)" />
      {/* bottom shell */}
      <path d="M26 96c0 18 33 32 74 32s74-14 74-32c0-6-4-9-10-9H36c-6 0-10 3-10 9z" fill="#c74a6b" />
      <path d="M30 100c8 12 36 20 70 20s62-8 70-20" fill="none" stroke="#a93656" strokeWidth="3" />
      {/* filling */}
      <path d="M30 86c0-8 31-12 70-12s70 4 70 12-31 13-70 13-70-5-70-13z" fill="#f6d3dc" />
      <path d="M36 88c12 5 36 8 64 8s52-3 64-8" fill="none" stroke="#e9b3c1" strokeWidth="3" />
      {/* top shell */}
      <path d="M28 78c0-36 32-60 72-60s72 24 72 60c0 6-4 8-10 8H38c-6 0-10-2-10-8z" fill="#e0607f" />
      <path d="M34 80c10 4 36 6 66 6s56-2 66-6" fill="none" stroke="#c74a6b" strokeWidth="4" />
      <ellipse cx="74" cy="42" rx="22" ry="9" fill="#f08aa2" transform="rotate(-14 74 42)" />
      {/* crushed raspberry on top */}
      <g fill="#7d1f3a">
        <circle cx="118" cy="34" r="2.4" />
        <circle cx="132" cy="44" r="2" />
        <circle cx="110" cy="50" r="1.8" />
        <circle cx="144" cy="56" r="2.2" />
        <circle cx="126" cy="60" r="1.6" />
      </g>
    </svg>
  );
}

export function PavlovaArt() {
  return (
    <svg className="art" viewBox="0 0 200 150" aria-hidden="true">
      <ellipse cx="100" cy="138" rx="74" ry="8" fill="rgb(17 0 0 / .12)" />
      {/* meringue nest */}
      <path d="M34 70h132l-10 56c-1 6-6 10-12 10H56c-6 0-11-4-12-10z" fill="#f7eedb" />
      <g fill="none" stroke="#e3d3b0" strokeWidth="3">
        <path d="M58 74l6 60" />
        <path d="M80 74l3 62" />
        <path d="M100 74v62" />
        <path d="M120 74l-3 62" />
        <path d="M142 74l-6 60" />
      </g>
      {/* cream */}
      <path
        d="M30 72c0-10 10-14 20-14 4-10 14-14 24-10 6-8 20-10 28-2 10-6 24-4 30 6 12-2 24 6 24 16 6 2 10 6 10 10-4 4-12 6-18 4-10 6-22 4-30 0-10 6-26 6-36 0-10 6-26 4-34-2-8 2-18 0-18-8z"
        fill="#fffdf6"
      />
      {/* berries: raspberry pink and blueberry, never the warning red */}
      <circle cx="86" cy="44" r="13" fill="#c2185b" />
      <circle cx="110" cy="40" r="13" fill="#ad1457" />
      <circle cx="82" cy="40" r="3.5" fill="#f48fb1" />
      <circle cx="106" cy="35" r="3.5" fill="#f48fb1" />
      <circle cx="64" cy="54" r="8" fill="#283593" />
      <circle cx="134" cy="52" r="8" fill="#1a237e" />
      <circle cx="62" cy="52" r="2" fill="#7986cb" />
      <circle cx="132" cy="50" r="2" fill="#7986cb" />
      {/* mint leaf */}
      <path d="M118 30c10-14 26-16 34-12-4 10-18 18-34 12z" fill="#2e7d32" />
      <path d="M120 30c10-4 20-8 30-11" stroke="#1b5e20" strokeWidth="1.5" fill="none" />
    </svg>
  );
}
