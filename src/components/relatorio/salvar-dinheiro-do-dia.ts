import { supabase } from "@/integrations/supabase/client";
import { syncLeaderboardRevenue } from "@/utils/syncDailySales";
import { ajustarDinheiro, type ContaDinheiro } from "./ajustar-dinheiro-conta";

/** Writes the cash of one day ("Dinheiro" of the report and the question about a day left open):
    "Vendeu" is kept, the cash comes out of Pix/card, then out of "falta cair". Nothing is written
    when the cash is above what was sold (acimaDoVendido > 0). */
export async function salvarDinheiroDoDia(userId: string, date: string, novo: number): Promise<ContaDinheiro> {
  const { data: row, error: selErr } = await supabase
    .from("daily_sales")
    .select("id, cash_sales, pix_sales, card_sales, total_profit, total_debt")
    .eq("user_id", userId)
    .eq("date", date)
    .maybeSingle();
  if (selErr) throw selErr;
  if (!row) throw new Error("sem dia");
  const r = row as { id: string; cash_sales: number | null; pix_sales: number | null; card_sales: number | null; total_profit: number | null; total_debt: number | null };
  const c = ajustarDinheiro({
    cash: Number(r.cash_sales) || 0, pix: Number(r.pix_sales) || 0, card: Number(r.card_sales) || 0,
    caiu: Number(r.total_profit) || 0, debt: Number(r.total_debt) || 0,
  }, novo);
  if (c.acimaDoVendido > 0) return c;
  const { error } = await supabase
    .from("daily_sales")
    // dinheiro_informado: he said it, so the day is not asked again (VANT Quick sales have no form)
    .update({ cash_sales: c.cash, pix_sales: c.pix, card_sales: c.card, total_profit: c.caiu, total_debt: c.debt, unpaid_sales: c.debt > 0 ? 1 : 0, dinheiro_informado: c.cash, updated_at: new Date().toISOString() } as never)
    .eq("id", r.id);
  if (error) throw error;
  try { await (supabase as any).rpc("banco_reconciliar_me"); } catch { /* no bank: nothing to do */ }
  await syncLeaderboardRevenue(userId);
  return c;
}
