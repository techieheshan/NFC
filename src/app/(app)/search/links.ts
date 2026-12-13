/** Addresses inside Search v2. Pure, so the screens and the tests build the same links. */
export type FindParams = { q?: string; school?: string; year?: string; course?: string; status?: string; show?: string };

export const SEARCH_START = "/search";
export const PAYMENTS_TAB = "/search?tab=payments";

export function findHref(p: FindParams): string {
  const s = new URLSearchParams({ view: "find" });
  for (const k of ["q", "school", "year", "course", "status", "show"] as const) {
    const v = p[k];
    if (v) s.set(k, v);
  }
  return `/search?${s.toString()}`;
}

/** The same search without one filter (a chip's X), or without all of them ("Clear all": the typed words stay). */
export const withoutParam = (p: FindParams, key: keyof FindParams) => findHref({ ...p, [key]: undefined, show: undefined });
export const clearFilters = (p: FindParams) => findHref({ q: p.q });
