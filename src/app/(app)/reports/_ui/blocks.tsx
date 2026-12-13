import type { ReactNode } from "react";

import type { Placement } from "@/lib/paginate";

/**
 * The building blocks of the report prints (the look of Payment details): purple band, total boxes, headed tables.
 * Pure (no hooks), so tests render them with renderToStaticMarkup. They show the values they are given and add up nothing.
 */
export type PrintBlock = { id: string; table: boolean; render: (slice?: Placement) => ReactNode };
export type PrintMeta = { generatedText: string; generatedBy: string };

const plain = (id: string, node: ReactNode): PrintBlock => ({ id, table: false, render: () => node });

export const bandBlock = (title: string, sub: string): PrintBlock =>
  plain(
    "band",
    <div className="sl-sec">
      <div className="sl-band">
        <div><h1>{title}</h1><div className="sub">{sub}</div></div>
        <div className="logo">XENON INSTITUTE</div>
      </div>
    </div>,
  );

export const kpiBlock = (items: { label: string; value: string | number }[], id = "kpis"): PrintBlock =>
  plain(
    id,
    <div className="sl-sec sl-kpis">
      {items.map((k, i) => (
        <div key={k.label} className={`sl-kpi k${(i % 4) + 1}`}><span>{k.label}</span><b>{k.value}</b></div>
      ))}
    </div>,
  );

export const noteBlock = (id: string, text: ReactNode, meta: PrintMeta, warning?: string): PrintBlock =>
  plain(
    id,
    <div className="sl-sec">
      {warning && <p className="sl-note red">{warning}</p>}
      <p className="sl-meta">{text} Generated {meta.generatedText} (Colombo time) by {meta.generatedBy}.</p>
    </div>,
  );

export const emptyBlock = (id: string, text: string): PrintBlock => plain(id, <div className="sl-sec sl-empty">{text}</div>);

export type PrintColumn = { label: string; width: number; num?: boolean; cls?: string };

export function tableBlock({
  id,
  title,
  columns,
  rows,
  foot,
  empty,
}: {
  id: string;
  title: string;
  columns: PrintColumn[];
  rows: ReactNode[][];
  foot?: ReactNode[];
  empty?: string;
}): PrintBlock {
  const cellClass = (c: PrintColumn) => [c.num ? "num" : "", c.cls ?? ""].filter(Boolean).join(" ") || undefined;
  return {
    id,
    table: true,
    render: (s) => {
      const shown = s?.rowStart === undefined ? rows : rows.slice(s.rowStart, s.rowEnd);
      const last = s?.last !== false;
      return (
        <div className="sl-sec">
          {s?.continued ? <div className="sl-cont">{title} (continued)</div> : <div className="sl-h3">{title}</div>}
          <table className="sl-table">
            <colgroup>{columns.map((c, i) => <col key={i} style={{ width: c.width }} />)}</colgroup>
            <thead data-part="thead">
              <tr>{columns.map((c, i) => <th key={i} className={c.num ? "num" : undefined}>{c.label}</th>)}</tr>
            </thead>
            <tbody>
              {shown.map((cells, i) => (
                <tr key={(s?.rowStart ?? 0) + i} data-row className={((s?.rowStart ?? 0) + i) % 2 === 0 ? "b0" : "b1"}>
                  {cells.map((v, j) => <td key={j} className={cellClass(columns[j])}>{v}</td>)}
                </tr>
              ))}
              {rows.length === 0 && empty && (
                <tr><td colSpan={columns.length} className="dim">{empty}</td></tr>
              )}
            </tbody>
            {foot && last && (
              <tfoot>
                <tr>{foot.map((v, j) => <td key={j} className={cellClass(columns[j])}>{v}</td>)}</tr>
              </tfoot>
            )}
          </table>
        </div>
      );
    },
  };
}
