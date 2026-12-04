# Who writes revenue (daily_sales money columns) — map of 04/12/2026

The Report's "caiu" is `daily_sales.total_profit` (cash + Pix + card received); "faltou" is
`total_debt` (calote); "vendas" are `defcon_sales` rows (taps). The invariant we want for one
day is **caiu + faltou = vendido**, and "vendido" only changes when a sale is made or undone.

Measured on production (30 days to 03/12, 1,232 closed days with taps and a report row):
683 consistent; 20 lower (−R$ 3.6k); 529 higher (+R$ 37.8k), of which 37 days (+R$ 4.1k) are
the "cash adjustment moved money to Pix and the cash stayed" pattern.

| # | Kind of money | Writer | Where | Changes "vendido"? | Status |
|---|---|---|---|---|---|
| 1 | Sale inside DEFCON (legacy) | blocks → `syncDailySales` | `src/utils/syncDailySales.ts` | yes (the sale) | rebuilds from hour blocks |
| 2 | Sale inside DEFCON (server totals / Quick) | `defcon_recalcular` | SQL | yes | derived from the ledger |
| 3 | Sale outside DEFCON | `DailySalesForm` | `src/components/DailySalesForm.tsx` | yes | intended |
| 4 | Day re-typed by the seller | `DefconAjustarDiaModal` + `ajustar-dia-conta.ts` | `src/components/defcon/` | seller types "vendido" (empty = what was received); received above it blocks saving | fixed 04/12 |
| 5 | Cash adjustment (Relatório) | `AjustarDinheiro` | `src/components/relatorio/AjustarDinheiro.tsx` | no — cash above sold is refused | fixed by #246 |
| 6 | End-of-day cash count | `DefconEndScreen` (`onSaveBreakdown`) | `src/components/defcon/DefconEndScreen.tsx` | no — refuses received > sold | ok |
| 7 | Pix that arrived later (no bank) | `pix-depois` + `faturamento-regra.ts` | `src/components/defcon/foco/pix-depois.tsx` | no — lowers "faltou" up to what was missing (it used to add the full value and could create a day) | fixed 04/12 |
| 8 | Payment received later | `RegistrarRecebimentoModal` + `faturamento-regra.ts` | `src/components/relatorio/RegistrarRecebimentoModal.tsx` | no — capped at "faltou" (same shared rule) | ok |
| 9 | Unpaid marked at closing | `FechamentoDoDia` | `src/components/relatorio/FechamentoDoDia.tsx` | no — caiu ↓, faltou ↑ | ok |
| 10 | Pix imported by Open Finance | `banco_reconciliar` | SQL | bank-found sales count (as before, up to + R$ 500); the cash moved from Pix is not counted twice; above the tolerance waits in `banco_excedente_dia` until confirmed (`banco_excesso_ok`, which never re-counts moved cash); from 04/12 on | fixed 04/12 |
| 11 | Pix of the day typed manually | `pix_dia_manual` | SQL | writes no money, only the flag that keeps the bank off that day | ok (tested) |
| 12 | Paid charge (Cobrador) | `cobranca_registrar_paga` | SQL | no — lowers "faltou" of the sale day up to what was missing (it used to add the full value and could create a day) | fixed 04/12 |
| 13 | Admin correction | `admin_corrigir_resultado_dia` | SQL | admin only | ok (audited) |
| 14 | PDF import | `ImportPdfDialog` | `src/components/ImportPdfDialog.tsx` | yes (history import) | intended |
| 15 | Reset day ("Zerar DEFCON") | `useDefconChallenge` | `src/hooks/useDefconChallenge.ts` | zeroes the day | intended |
| — | Costs only (not revenue) | `QuickExpenseButton`, `DefconHub`, `custo-rapido-historico`, Mercado functions | — | no | out of scope |

Physical cash is entered only through #3, #4, #5 and #6. Reversals and corrections go through #7–#9 and #13.
Since 04/12 every row follows one rule: **caiu + faltou = vendido; only a sale raises vendido.**
Kinds of money kept apart: revenue (caiu), receipt of an older sale (lowers that day's faltou),
bank sales (count), bank money above the tolerance (`banco_excedente_dia`, pending confirmation), adjustments (re-split, never new money).
FAT-01 (fixed 04/12): a Pix is linked to an older sale only with evidence — the payer is the customer written down as "vai pagar no Pix" (`defcon_clients`, every word of a 2+ word name) within 30 days, and it fits what that customer owed. Linked: lowers the sale day's faltou (reconciliation and Financial Core alike) and is not a sale of the arrival day; the bank keeps the real date. Not linked: stays an entry of the day it arrived.
Each row has its own test in `src/test/fontes-faturamento.test.ts` (and SQL case 81 for #10–#12).
