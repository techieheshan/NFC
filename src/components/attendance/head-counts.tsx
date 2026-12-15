import Link from "next/link";

export type HeadKey = "registered" | "attended" | "absent";

/**
 * The head count: registered, attended, did not attend. Registered = attended + did not attend.
 *
 * Payments are not here on purpose: they are shown once, by `MonthStateLine`. On the class page `pick` turns the three boxes
 * into the choice of which students to list. No `:has()`, nothing newer than Chrome 102.
 */
export function HeadCounts({
  registered,
  attended,
  didNotAttend,
  pick,
}: {
  registered: number;
  attended: number;
  didNotAttend: number;
  pick?: { active: HeadKey; href: (key: HeadKey) => string };
}) {
  const cells: { key: HeadKey; label: string; n: number; tone: string }[] = [
    { key: "registered", label: "Registered", n: registered, tone: "border-violet-400 bg-violet-100 text-violet-900" },
    { key: "attended", label: "Attended", n: attended, tone: "border-emerald-500 bg-emerald-100 text-emerald-900" },
    { key: "absent", label: "Did not attend", n: didNotAttend, tone: "border-amber-500 bg-amber-100 text-amber-900" },
  ];
  return (
    <ul className="grid grid-cols-3 gap-2" data-head-counts>
      {cells.map((c) => {
        const look = `flex h-full min-w-0 flex-col items-center gap-1 rounded-lg border-2 px-1 py-2 text-center ${
          c.n > 0 ? c.tone : "border-border bg-muted text-muted-foreground"
        }`;
        const body = (
          <>
            <span className="text-[28px] leading-none font-bold tabular-nums">{c.n}</span>
            <span className="text-xs leading-tight font-medium break-words">{c.label}</span>
          </>
        );
        return (
          <li key={c.key} className="min-w-0">
            {pick ? (
              <Link
                href={pick.href(c.key)}
                replace
                scroll={false}
                aria-current={pick.active === c.key ? "true" : undefined}
                className={`${look} ${pick.active === c.key ? "ring-primary ring-2 ring-offset-1" : ""}`}
              >
                {body}
              </Link>
            ) : (
              <span className={look}>{body}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
