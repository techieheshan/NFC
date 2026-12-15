/** The two fees that are taken at the counter. At 0 (or left empty, which saves as 0) nobody is charged, and nothing else says so. */
const COUNTER_FEES: Record<string, string> = { admission_fee: "Admission fee", smart_card_fee: "Smart card fee" };

/** The warning for a counter fee that charges nothing, else null. A warning only: 0 can be a real choice, so saving stays allowed. */
export function zeroFeeWarning(key: string, value: string | undefined): string | null {
  const name = COUNTER_FEES[key];
  if (!name || Number(value) > 0) return null;
  return `${name} is Rs 0: students are not charged.`;
}
