/* Next EFFECTIVE due date of a bill (local noon). Moved as it was from Finances.tsx (01/01/2027) so the vault
   can order the bills by the very same rule.
   - Recurring: next monthly occurrence of the day of due_date, clamped to the month's last day; if this month's
     cycle is already paid, next month's. A due_date still in the future is the first one.
   - One-off: the due_date itself. Without due_date → null (recurring: today). */
import { getBrazilDate } from "@/shared/lib/date-utils";

export interface ComVencimento { due_date: string | null; recurring: boolean; paid_cycle?: string | null }

export function proximoVencimento(bill: ComVencimento): Date | null {
  if (bill.recurring) {
    if (!bill.due_date) {
      const base = new Date();
      return new Date(base.getFullYear(), base.getMonth(), base.getDate(), 12, 0, 0, 0);
    }
    if (bill.due_date > getBrazilDate()) return new Date(bill.due_date + "T12:00:00");
    const dueDay = Number(bill.due_date.slice(8, 10));
    const now = new Date();
    let year = now.getFullYear();
    let month = now.getMonth();
    if (bill.paid_cycle === getBrazilDate().slice(0, 7)) {
      month += 1;
      if (month > 11) { month = 0; year += 1; }
    }
    const lastDayOfMonth = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(dueDay, lastDayOfMonth), 12, 0, 0, 0);
  }
  if (!bill.due_date) return null;
  return new Date(bill.due_date + "T12:00:00");
}
