"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";

import { Button } from "@/components/ui/button";
import { hasOverflow, paginate, type Page } from "@/lib/paginate";

// The same measuring step as Payment details: it reads data-block, data-row and data-part="thead".
import { measure } from "../payment-details/print/print-view";
import type { PrintBlock } from "./blocks";
import type { SheetGeometry } from "./geometry";
import { printCss } from "./print-css";

const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/**
 * Report blocks laid out on fixed A4 sheets, for the browser's Print or "Save as PDF". Each segment starts a new sheet.
 * The caller memoises `segments`.
 */
export function A4View({
  segments,
  footer,
  backHref,
  geometry,
}: {
  segments: PrintBlock[][];
  footer: string;
  backHref: string;
  geometry: SheetGeometry;
}) {
  const defs = useMemo(() => new Map(segments.flat().map((d) => [d.id, d])), [segments]);
  const [pages, setPages] = useState<Page[] | null>(null);
  const measureRef = useRef<HTMLDivElement>(null);

  // Measure after the fonts are ready (a Sinhala name wraps differently from a Latin one), then fill the sheets.
  useEffect(() => {
    let live = true;
    (async () => {
      await document.fonts.ready;
      await frame();
      await document.fonts.ready;
      await frame();
      if (!live || !measureRef.current) return;
      const root = measureRef.current;
      setPages(segments.flatMap((seg) => paginate(measure(root, seg), geometry.contentH)));
    })();
    return () => {
      live = false;
    };
  }, [segments, geometry]);

  const total = pages?.length ?? 0;

  return (
    <div className="sl-doc mx-auto max-w-3xl space-y-3">
      <style>{printCss(geometry)}</style>
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="ghost" className="-ml-3 h-12 px-3">
          <Link href={backHref}><ArrowLeft className="size-4" aria-hidden /> Back</Link>
        </Button>
        <Button className="h-12 gap-2" onClick={() => window.print()} disabled={!pages}>
          <Printer className="size-4" aria-hidden /> Print or save as PDF
        </Button>
      </div>
      <p className="no-print text-muted-foreground text-sm">
        {pages ? `${total} A4 page${total === 1 ? "" : "s"}. To make a PDF, press Print and choose “Save as PDF”.` : "Preparing pages…"}
      </p>
      {pages && hasOverflow(pages) && (
        <p role="alert" className="no-print text-destructive text-sm">A row is taller than a page and may be cut off on paper.</p>
      )}

      {!pages && (
        <div ref={measureRef} className="sl-measure" aria-hidden>
          {segments.flat().map((d) => <div key={d.id} data-block={d.id}>{d.render()}</div>)}
        </div>
      )}

      {pages && (
        <div className="sl-preview">
          <div className="sl-pages">
            {pages.map((p, i) => (
              <div key={i} className="sl-frame">
              <div className="sl-sheet" data-sheet>
                {p.placements.map((pl) => (
                  <div key={`${pl.blockId}-${pl.rowStart ?? 0}`}>{defs.get(pl.blockId)!.render(pl.rowStart === undefined ? undefined : pl)}</div>
                ))}
                <div className="sl-foot">
                  <span>{footer}</span>
                  <span>Page {i + 1} of {total}</span>
                </div>
              </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
