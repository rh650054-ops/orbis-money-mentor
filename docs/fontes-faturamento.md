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
| 4 | Day re-typed by the seller | `DefconAjustarDiaModal` | `src/components/defcon/DefconAjustarDiaModal.tsx` | seller types "vendido"; warns when caiu > vendido but saves | **to cap** (next PR) |
| 5 | Cash adjustment (Relatório) | `AjustarDinheiro` | `src/components/relatorio/AjustarDinheiro.tsx` | **must not** | fixed by #246 |
| 6 | End-of-day cash count | `DefconEndScreen` (`onSaveBreakdown`) | `src/components/defcon/DefconEndScreen.tsx` | no — refuses received > sold | ok |
| 7 | Pix that arrived later (no bank) | `pix-depois` + `late_pix_entries` | `src/components/defcon/foco/pix-depois.tsx` | no — only lowers "faltou" | ok |
| 8 | Payment received later | `RegistrarRecebimentoModal` | `src/components/relatorio/RegistrarRecebimentoModal.tsx` | no — capped at "faltou" | ok |
| 9 | Unpaid marked at closing | `FechamentoDoDia` | `src/components/relatorio/FechamentoDoDia.tsx` | no — caiu ↓, faltou ↑ | ok |
| 10 | Pix imported by Open Finance | `banco_reconciliar` | SQL | to be checked against #4/#5 re-splits | **to audit** |
| 11 | Pix of the day typed manually | `pix_dia_manual` | SQL | to be checked | **to audit** |
| 12 | Paid bill / charge | `cobranca_registrar_paga` | SQL | to be checked | **to audit** |
| 13 | Admin correction | `admin_corrigir_resultado_dia` | SQL | admin only | ok (audited) |
| 14 | PDF import | `ImportPdfDialog` | `src/components/ImportPdfDialog.tsx` | yes (history import) | intended |
| 15 | Reset day ("Zerar DEFCON") | `useDefconChallenge` | `src/hooks/useDefconChallenge.ts` | zeroes the day | intended |
| — | Costs only (not revenue) | `QuickExpenseButton`, `DefconHub`, `custo-rapido-historico`, Mercado functions | — | no | out of scope |

Physical cash is entered only through #3, #4, #5 and #6. Reversals and corrections go through #7–#9 and #13.
After #246, #4 and the three server writers (#10–#12) are the remaining places where "caiu" can
grow without a sale; they are the next PR, with tests per row of this table.
