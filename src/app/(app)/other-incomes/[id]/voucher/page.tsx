import { notFound } from "next/navigation";

import { requireNavAccess } from "@/lib/authz";

import { getIncome } from "../../actions";
import { IncomeReceipt } from "./income-receipt";

export const metadata = { title: "Receipt" };

/** The receipt of one income. ADMIN + STAFF; a TEACHER, a junk id or a missing income is not-found. */
export default async function IncomeReceiptPage({ params }: PageProps<"/other-incomes/[id]/voucher">) {
  await requireNavAccess("/other-incomes");
  const { id } = await params;
  const income = await getIncome(Number(id));
  if (!income) notFound();

  return <IncomeReceipt income={income} />;
}
