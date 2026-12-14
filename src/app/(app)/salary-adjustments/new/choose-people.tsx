"use client";

import { useState } from "react";
import { Check, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { hasWords, searchWords } from "@/lib/student-list-view";

/**
 * People are ticked in a pop-up and only count once Done is pressed, so scrolling the form can never pick anyone by
 * accident. Cancel, Escape or a tap outside leave the choice as it was.
 */
export function ChoosePeople({ group, people, chosen, onDone }: { group: string; people: { key: string; name: string }[]; chosen: string[]; onDone: (keys: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const words = searchWords(query);
  const listed = people.filter((p) => hasWords(p.name, words));
  const change = (next: boolean) => {
    if (next) { setDraft(chosen); setQuery(""); }
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-12 w-full border-2 text-base">
          <Plus className="size-5" aria-hidden />
          {chosen.length > 0 ? `Add or change ${group}` : `Choose ${group}`}
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="flex max-h-full flex-col gap-3 sm:max-w-md" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div>
          <DialogTitle className="text-lg font-bold">Choose {group}</DialogTitle>
          <DialogDescription className="text-muted-foreground text-sm">Tick the names, then press Done.</DialogDescription>
        </div>
        {people.length > 6 && (
          <Input type="search" aria-label={`Search ${group}`} placeholder="Search" className="h-12 shrink-0 text-base" value={query} onChange={(e) => setQuery(e.target.value)} />
        )}
        <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
          {listed.map((p) => {
            const on = draft.includes(p.key);
            return (
              <li key={p.key}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setDraft((d) => (on ? d.filter((k) => k !== p.key) : [...d, p.key]))}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-2xl border-2 px-3 py-2 text-left ${on ? "border-primary bg-secondary font-semibold" : ""}`}
                >
                  <span className={`grid size-6 shrink-0 place-items-center rounded-md border-2 ${on ? "border-primary bg-primary text-primary-foreground" : ""}`} aria-hidden>
                    {on && <Check className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1 break-words">{p.name}</span>
                </button>
              </li>
            );
          })}
          {listed.length === 0 && <li className="text-muted-foreground p-3 text-sm">Nothing matches.</li>}
        </ul>
        <div className="flex shrink-0 gap-2">
          <Button type="button" variant="outline" className="h-12 flex-1" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="button" className="h-12 flex-1 text-base" onClick={() => { onDone(draft); setOpen(false); }}>Done ({draft.length})</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
