/** An address with only the filters that are set, so the screens and the print pages build the same links. Pure. */
export function hrefWith(path: string, params: Record<string, string | number | null | undefined> = {}): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null && value !== "") q.set(key, String(value));
  const out = q.toString();
  return out ? `${path}?${out}` : path;
}
