"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { friendlyDate } from "@/lib/friendly-date";

import { CalendarSheet } from "../_ui/pickers";
import { screenHref } from "./links";

/** Choose any days: tap From, tap To, then Show. The server checks the range again (31 days on screen). */
export function RangePicker({ from, to }: { from: string; to: string }) {
  const [a, setA] = useState(from);
  const [b, setB] = useState(to);
  const box = (label: string, value: string, set: (d: string) => void) => (
    <CalendarSheet
      value={value}
      title={label === "From" ? "First day" : "Last day"}
      hint="Tap a day."
      onPick={set}
      trigger={
        <button type="button" data-date={value} className="focus-visible:ring-ring flex min-h-12 w-full min-w-0 items-center gap-2 rounded-2xl border bg-[#f7f3fd] px-3 py-1.5 text-left focus-visible:ring-2 focus-visible:outline-none">
          <span className="min-w-0 flex-1">
            <span className="text-muted-foreground block text-[11px] leading-tight">{label}</span>
            <span className="block text-sm font-semibold">{friendlyDate(value)}</span>
          </span>
          <ChevronDown className="size-4 shrink-0" aria-hidden />
        </button>
      }
    />
  );
  return (
    <div className="grid grid-cols-2 gap-2">
      {box("From", a, setA)}
      {box("To", b, setB)}
      <Button asChild variant="outline" className="col-span-2 h-12 rounded-xl">
        <Link href={screenHref(a, b)}>Show these days</Link>
      </Button>
    </div>
  );
}
