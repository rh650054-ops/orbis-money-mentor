# Day rows before 04/12 changed after the single revenue rule (checked 05/12/2026)

History preserved: nothing below was reverted or corrected (Rick, 05/12: no retroactive correction
without authorization).

| Account | Day | Changed (BRT) | Cause |
|---|---|---|---|
| Nicoly abreu | 02/12 | 04/12 21:44 | the seller's own edit of the day in the app (no bank connection, no DEFCON sale that day) |
| Ronald samuel | 03/12 | 04/12 22:15 | nightly reconciliation (old rule for days < 04/12): part of the tapped Pix the bank did not see moved to "faltou" (vendido unchanged, 809) |
| Daniel Antunes | 03/12 | 05/12 01:10 | same: Pix not seen moved to "faltou" (vendido unchanged, 404) |
| Yan Souza | 03/12 | 05/12 02:55 | same: Pix not seen moved to "faltou" (vendido unchanged, 460) |
| Eduardo Silveira | 03/12 | 05/12 01:55 | reconciliation, old rule: +R$ 45 found by the bank within the R$ 500 tolerance (375 → 420) |
| Carlos Manoel | 03/12 | 05/12 02:50 | reconciliation, old rule: +R$ 151 found by the bank within the tolerance (700 → 851) |
| Rick | 03/12 | 05/12 07:54 | Rick approved 5 resale Pix (Yan / Gustavo) and ran the reconciliation by hand |

Why days before 04/12 still move: the reconciliation reads each day after its bank read, with a window of
6 days; days before `faturamento_regra_desde()` (04/12) keep the old rule. These 7 days were in an **open**
period (week 30/11–06/12, not frozen). The window naturally stops reaching days before 04/12 on 10/12.

Closed periods: on 05/12 we also found day rows rewritten inside frozen prize periods (Nov month: 25 rows /
21 accounts; weeks 16–22/11 and 23–29/11: 16 and 13 rows; none of a prize winner; the frozen prize values
never changed). From migration `20261205150000_reconciliacao_respeita_periodo_encerrado` on, the
reconciliation skips any day inside a frozen weekly or monthly prize period (SQL case 89).
