"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/cents";
import { friendlyDate } from "@/lib/friendly-date";
import { incomeVoucherRef } from "@/lib/other-income";

import type { IncomeRow } from "../../actions";

/**
 * The receipt of an other income ("IN-<id>"), on the same 58 mm slip the students get. It uses the same paper classes and the same
 * `#xenon-print` technique as the class receipt (`payment/receipt.tsx`, which is NOT touched: its Paper is private, so the few lines are
 * copied here). A cancelled income prints with a CANCELLED band. Black on white: thermal paper has no colour.
 */
export function IncomeReceipt({ income }: { income: IncomeRow }) {
  const paperRef = useRef<HTMLDivElement>(null);
  const reference = incomeVoucherRef(income.id);

  // Copies the paper into #xenon-print (a direct child of <body>); globals.css hides everything else while printing.
  useEffect(() => {
    const paper = paperRef.current;
    if (!paper) return;
    let host = document.getElementById("xenon-print");
    if (!host) {
      host = document.createElement("div");
      host.id = "xenon-print";
      document.body.appendChild(host);
    }
    host.dataset.reference = reference;
    host.innerHTML = paper.outerHTML;
  }, [income, reference]);

  return (
    <div className="space-y-4">
      <div className="flex justify-center">
        <div ref={paperRef} data-receipt className="receipt-paper w-[384px] max-w-full border bg-white px-3 py-2 font-mono text-[13px] leading-tight text-black">
          <div className="text-center">
            <p className="text-base font-bold tracking-widest">XENON</p>
            <p className="text-[11px]">Institute</p>
            <p className="text-[11px]">Money received</p>
          </div>
          {income.cancelled && (
            <>
              <Rule />
              <div className="border-y-2 border-black py-0.5 text-center">
                <p className="text-[15px] font-bold tracking-widest">*** CANCELLED ***</p>
                <p className="text-[11px]">by {income.cancelledBy ?? "an admin"}</p>
                <p className="text-[11px] break-words">{income.cancelReason}</p>
              </div>
            </>
          )}
          <Rule />
          <Row left={friendlyDate(income.date)} right={income.enteredAt ?? ""} />
          <Row left="Receipt" right={reference} />
          {income.source && (
            <>
              <Rule />
              <p className="font-bold break-words">{income.source}</p>
            </>
          )}
          <Rule />
          <p className="break-words">{income.categoryLabel}</p>
          <p className="text-right tabular-nums">{formatMoney(income.amount)}</p>
          {income.note && <p className="mt-1 text-[11px] break-words">{income.note}</p>}
          <Rule />
          <div className="flex justify-between text-[15px] font-bold">
            <span>TOTAL</span>
            <span className="tabular-nums">{formatMoney(income.amount)}</span>
          </div>
          <Rule />
          <Row left="Paid by" right={income.method === "CASH" ? "Cash" : "Bank transfer"} />
          <Row left="Taken by" right={income.receivedBy} />
          <p className="mt-1 text-center text-[11px]">{income.cancelled ? "This receipt has been cancelled." : "Thank you"}</p>
        </div>
      </div>
      <div className="no-print mx-auto flex max-w-md gap-2">
        <Button variant="outline" className="min-h-11 flex-1 gap-2" onClick={() => window.print()}>
          <Printer className="size-4" aria-hidden />
          Print
        </Button>
        <Button asChild className="min-h-11 flex-1">
          <Link href="/other-incomes">Done</Link>
        </Button>
      </div>
    </div>
  );
}

function Row({ left, right }: { left: string; right: string }) {
  return (
    <div className="flex justify-between gap-2">
      <span>{left}</span>
      <span className="text-right">{right}</span>
    </div>
  );
}

function Rule() {
  return <div className="my-1 border-t border-dashed border-black" />;
}
