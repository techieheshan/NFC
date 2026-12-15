"use client";

import { useState, useTransition } from "react";

import type { ChangeFeeResult, EnrolmentView } from "./actions";
import { BottomSheet } from "./bottom-sheet";
import { TierSwitch, classTitle, type FeeTierOption } from "./parts";

/**
 * "Change fee": move one enrolment between Full, Half and 25%. ADMIN only (the button is only
 * drawn for admins, and `changeFeeTier` refuses anyone else on its own). Free tiers are neither
 * offered nor changeable here. It decides nothing about money: the server re-reads both tiers,
 * and no payment is created or edited — months already paid keep their amount.
 */

/** A tier that charges something. Free (multiplier 0) is left out, as the server does. */
export const isChargeableTier = (t: Pick<FeeTierOption, "multiplier">) => Number(t.multiplier) !== 0;

export function ChangeFeeDialog({
  enrolment,
  feeTiers,
  changeFeeTier,
  onChanged,
  onClose,
  children,
}: {
  enrolment: EnrolmentView;
  feeTiers: FeeTierOption[];
  changeFeeTier: (enrolmentId: number, feeTierId: number) => Promise<ChangeFeeResult>;
  onChanged: () => void;
  onClose: () => void;
  /** The rest of the class sheet (removing the class). */
  children?: React.ReactNode;
}) {
  const options = feeTiers.filter(isChargeableTier);
  const [tierId, setTierId] = useState(String(enrolment.feeTierId));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const chosen = options.find((t) => String(t.id) === tierId);
  const unchanged = tierId === String(enrolment.feeTierId);

  const submit = () => {
    setError(null);
    start(async () => {
      const res = await changeFeeTier(enrolment.id, Number(tierId));
      if (res.ok) {
        onChanged();
        onClose();
      } else {
        setError(res.error);
      }
    });
  };

  return (
    <BottomSheet title={classTitle(enrolment.course, enrolment.teacher)} onClose={() => !pending && onClose()}>
      <p className="-mt-1 pb-2 text-sm">{enrolment.teacher}</p>
      <p className="pb-1.5 text-[13px] font-bold">Fee (admin only)</p>
      <TierSwitch
        label="Fee"
        tiers={options}
        value={tierId}
        onChange={(v) => {
          setTierId(v);
          setError(null);
        }}
      />

      <p className="py-2 text-[13px] text-[#6b6485]">
        {chosen && !unchanged
          ? <>New months will be charged at {chosen.label}. Months already paid keep their amount.</>
          : "Paid months keep their amount."}
      </p>

      {error && (
        <p role="alert" className="pb-2 text-sm text-[#b42318]">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={submit}
          disabled={pending || unchanged || !chosen}
          className="h-12 w-full rounded-2xl bg-[#7c2fd6] text-base font-bold text-white disabled:opacity-50"
        >
          {pending ? "Saving…" : "Change fee"}
        </button>
        {children}
        <button
          type="button"
          onClick={onClose}
          disabled={pending}
          className="h-12 w-full rounded-2xl border border-[#e7e0f6] bg-white text-base font-semibold disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </BottomSheet>
  );
}
