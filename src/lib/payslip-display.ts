/**
 * What a payslip SHOWS. Every part is a Settings switch (a `Setting` row, default on), read by the printed A4
 * sheet, the payslip PDF and a teacher's own payslip screen. ADMIN and STAFF screens always show everything.
 *
 * Display only: no figure is calculated here or changed by a switch. Teacher share, the advances total, the
 * adjustment lines and Final salary have no switch on purpose — without them the pay would not add up.
 */

export const PAYSLIP_PARTS = [
  { part: "institutePercent", key: "payslip_show_institute_percent", label: "Institute share %", help: "The percentage next to each class." },
  { part: "instituteMoney", key: "payslip_show_institute_money", label: "Institute share (money)", help: "A teacher can still work it out from Money collected minus Teacher share. Turn off Money collected too to keep it private." },
  { part: "gross", key: "payslip_show_gross", label: "Money collected", help: "Also leaves off the Who paid what list." },
  { part: "rate", key: "payslip_show_rate", label: "Fee per card", help: "Also leaves off the Who paid what list." },
  { part: "lineTeacher", key: "payslip_show_line_teacher", label: "Teacher amount per class", help: "The total Teacher share always shows." },
  { part: "cards", key: "payslip_show_cards", label: "Number of cards and students", help: "Also leaves off Full / Half counts and the Who paid what list." },
  { part: "tiers", key: "payslip_show_tiers", label: "Full / Half / 25% counts", help: "" },
  { part: "breakdown", key: "payslip_show_breakdown", label: "Who paid what list", help: "Turning it off helps a busy month fit on one page." },
  { part: "advanceDetails", key: "payslip_show_advance_details", label: "Each advance, one by one", help: "The total of advances always shows." },
  { part: "authorizer", key: "payslip_show_authorizer", label: "Who authorised each advance", help: "" },
  { part: "adjustmentNotes", key: "payslip_show_adjustment_notes", label: "Notes under salary adjustments", help: "The agreed date and note." },
  { part: "contact", key: "payslip_show_teacher_contact", label: "Teacher's NIC and phone", help: "" },
  { part: "signatures", key: "payslip_show_signatures", label: "Signature lines", help: "" },
] as const;

export type PayslipPart = (typeof PAYSLIP_PARTS)[number]["part"];
export type PayslipShow = Record<PayslipPart, boolean>;

export const SHOW_ALL = Object.fromEntries(PAYSLIP_PARTS.map((p) => [p.part, true])) as PayslipShow;

/** Stored values → what to show. A missing row means on: nothing disappears until someone turns it off. */
export function payslipShowFrom(value: (key: string) => string | null | undefined): PayslipShow {
  return Object.fromEntries(PAYSLIP_PARTS.map((p) => [p.part, (value(p.key) ?? "on") === "on"])) as PayslipShow;
}

/** "Who paid what" prints counts, fees and amounts, so hiding any of those hides the list too. */
export const showsBreakdown = (show: PayslipShow) => show.breakdown && show.gross && show.rate && show.cards;

export const showsTiers = (show: PayslipShow) => show.tiers && show.cards;
