# Start with a marked day (day 1 plans, day 2 sells)

Status: **prepared on a branch, nothing applied**. Rule given by Rick on 25/12/2026: the 3 free days
count from the marked day, never past 7 days after the sign-up.

`trial_end = min(marked day + 2, sign-up + 7)`, until 23:59 in Brasília. `trial_start` = eve of the
marked day, so the guided journey and the CRM (day 1/2/3) follow it by themselves.

## What changes when it is on (new accounts only)
- After the year's number: day and hour, notice, home screen, "Combinado".
- Início: first card with the deal until the marked day.
- First real Foco: one bubble pointing at "Venda".
- Access block, plan screen, badge "faltam N dias", CRM and the daily "trials acabando" list read
  `trial_end`, so they follow with no change. The CRM support list needs `20261226101000`.

## What leaves the start of new accounts when it is on
- "Confere seu planejamento" (still available in the app, "Editar planejamento").
- The practice Foco stops being mandatory: it becomes a link.
- "Cobrança do corre" and "Missão do dia" wait behind the new card until the marked day.

## Not changed
Hotmart, Apple and Google (no store trial exists; the paid plan starts at the purchase), partners'
commissions, whoever is in the test today, whoever skips the marking, "Vou vender agora".

## Order to turn on
1. `20261226100000_comeco_dia_marcado.sql`, then `20261226101000_crm_suporte_dia_do_teste.sql`. Still off.
2. Create the notice key; private half as function secret `COMECO_VAPID_PRIVADA`, public half in `comeco_config.vapid_publica`.
3. Publish `comeco-avisos`; then `20261226102000_comeco_avisos_agenda.sql`.
4. Publish the site (while the switch is off it behaves as today).
5. `update comeco_config set ligado = true, desde = now()`.

## Way back
- Seconds: `update comeco_config set ligado = false`. New accounts get the old start; whoever already
  marked keeps the promised dates.
- Complete: rollback files `...102000`, `...101000`, `...100000`, in this order. Dates already promised are not cut.
