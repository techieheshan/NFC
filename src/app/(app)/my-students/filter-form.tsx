"use client";

import type { ReactNode } from "react";

/**
 * The class / teacher choosers as a GET form that sends itself when a <select> changes (the typed search box is NOT auto-sent, so it
 * does not reload on every key). Without JavaScript the "Show" button still works. State lives in the address (rule 17).
 */
export function FilterForm({ children }: { children: ReactNode }) {
  return (
    <form
      method="get"
      onChange={(e) => {
        if ((e.target as HTMLElement).tagName === "SELECT") e.currentTarget.requestSubmit();
      }}
      className="space-y-3"
    >
      {children}
    </form>
  );
}
