/**
 * Addresses inside Reports › Payment details. Pure, so the screen, the print page and the tests build the same links.
 */
export const PD_ROUTE = "/reports/payment-details";

const qs = (p: Record<string, string | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v) s.set(k, v);
  const out = s.toString();
  return out ? `?${out}` : "";
};

export const screenHref = (from: string, to: string, day?: string) => `${PD_ROUTE}${qs({ from, to, day })}`;
export const printHref = (from: string, to: string) => `${PD_ROUTE}/print${qs({ from, to })}`;
export const csvHref = (from: string, to: string) => `${PD_ROUTE}/csv${qs({ from, to })}`;
