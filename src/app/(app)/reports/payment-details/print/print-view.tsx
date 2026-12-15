"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";

import { Button } from "@/components/ui/button";
import { hasOverflow, paginate, type Block, type Page } from "@/lib/paginate";
import type { PaymentDetails } from "@/lib/payment-details";

import { footerText, makeSegments, type PrintBlock, type PrintMeta } from "./blocks";
import { CONTENT_H } from "./geometry";
import { PRINT_CSS } from "./print-css";

const CONT_LABEL = 20; // the "(continued)" line above a repeated header
const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

export function measure(root: HTMLElement, defs: PrintBlock[]): Block[] {
  return defs.map((def) => {
    const el = root.querySelector<HTMLElement>(`[data-block="${def.id}"]`);
    if (!el) return { id: def.id, height: 0 };
    const r = el.getBoundingClientRect();
    const inner = el.firstElementChild as HTMLElement | null;
    const mb = inner ? parseFloat(getComputedStyle(inner).marginBottom) || 0 : 0;
    const height = Math.ceil(r.height + mb);
    const rows = [...el.querySelectorAll<HTMLElement>("[data-row]")];
    if (!def.table || rows.length === 0) return { id: def.id, height };
    const rects = rows.map((x) => x.getBoundingClientRect());
    const thead = el.querySelector<HTMLElement>('[data-part="thead"]')?.getBoundingClientRect().height ?? 0;
    return {
      id: def.id,
      height,
      table: {
        top: Math.ceil(rects[0].top - r.top),
        contTop: Math.ceil(thead) + CONT_LABEL,
        rows: rects.map((x) => Math.ceil(x.height)),
        bottom: Math.ceil(r.bottom + mb - rects[rects.length - 1].bottom),
      },
    };
  });
}

/** Each segment is paginated on its own, so every day starts on a fresh sheet; page numbers run across them all. */
export function paginateSegments(segments: Block[][], height: number): Page[] {
  return segments.flatMap((blocks) => paginate(blocks, height));
}

export function PrintView({ details, meta, backHref }: { details: PaymentDetails; meta: PrintMeta; backHref: string }) {
  const segments = useMemo(() => makeSegments(details, meta), [details, meta]);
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
      setPages(paginateSegments(segments.map((seg) => measure(root, seg)), CONTENT_H));
    })();
    return () => {
      live = false;
    };
  }, [segments]);

  const total = pages?.length ?? 0;
  const foot = footerText(details.from, details.to);

  return (
    <div className="pd-doc mx-auto max-w-5xl space-y-4">
      <style>{PRINT_CSS}</style>
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" className="h-12">
          <Link href={backHref}><ArrowLeft className="size-4" aria-hidden /> Back</Link>
        </Button>
        <Button className="h-12 gap-2" onClick={() => window.print()} disabled={!pages}>
          <Printer className="size-4" aria-hidden /> Print or save as PDF
        </Button>
      </div>
      <p className="no-print text-muted-foreground text-sm">
        {pages
          ? `${total} landscape A4 page${total === 1 ? "" : "s"}. To make a PDF, press Print and choose “Save as PDF”. The pages scroll sideways inside the grey box.`
          : "Preparing pages…"}
      </p>
      {pages && hasOverflow(pages) && (
        <p role="alert" className="no-print text-destructive text-sm">
          A row is taller than a page and may be cut off on paper. Check the CSV for the full text.
        </p>
      )}

      {!pages && (
        <div ref={measureRef} className="pd-measure" aria-hidden>
          {segments.flat().map((d) => <div key={d.id} data-block={d.id}>{d.render()}</div>)}
        </div>
      )}

      {pages && (
        <div className="pd-preview">
          <div className="pd-pages">
            {pages.map((p, i) => (
              <div key={i} className="pd-sheet" data-sheet>
                {p.placements.map((pl) => (
                  <div key={`${pl.blockId}-${pl.rowStart ?? 0}`}>{defs.get(pl.blockId)!.render(pl.rowStart === undefined ? undefined : pl)}</div>
                ))}
                <div className="pd-foot">
                  <span>{foot}</span>
                  <span>Page {i + 1} of {total}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
