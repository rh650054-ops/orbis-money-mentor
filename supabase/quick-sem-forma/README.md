# The closing of the day: VANT Quick with 1 and 2 units, the cash typed, and the box counted by flavour

Asked by Rick on 02/01/2027. Before, `vant_quick_metodo` guessed how the customer paid: it copied the last
sale of the same value and, with none, wrote cash. The first guess of the day became every sale of the day.

## The rule
- The button offers 1 and 2 units of one price (the one most sold today), with the same-price flavours together.
  It never says a payment form nor a flavour: the box counted at the closing settles the flavour (`20270102160000_contagem_do_dia.sql`).
- The sale is saved as `method = 'pix'` with `defcon_sales.forma_aberta = true`, so totals, goal and ranking
  count it at once and no cash is invented. Older apps that send a form are ignored: the server decides.
- At the closing the seller types the cash (`daily_sales.dinheiro_informado`). With a bank the Pix and the
  card come from it, locked. With no bank (or a bank that did not read the day) the seller says Pix, card and cash: nothing
  is guessed, and the screen says how much is still missing (Rick, 02/01).
- A day left without an answer is asked on the Foco for 7 days (`quick_dinheiro_pendente`).
- Cash above or below what was launched is only said on the screen. No sale is created.

## Order to release (each step waits for Rick's yes)
1. Compare the live functions with the ones the migration replaces (`supabase/baseline`, `npm run drift`).
2. `20270102160000_contagem_do_dia.sql`, then `20270102190000_vant_quick_sem_forma.sql`. The two older migrations of this branch
   (`20261205130000`, `20261209140000`) are ALREADY in production: they only came to main with their tests.
3. The site. It also works on a database without the migration (the new block just never shows).
Do steps 2 and 3 together: between them the old closing shows the VANT Quick sales as Pix.
iPhone and Android get the new screens in their next version; the installed ones keep working.

## Undo
Previous site first, then `supabase/rollback/rollback_20270102190000_vant_quick_sem_forma.sql`, then
`supabase/rollback/rollback_20270102160000_contagem_do_dia.sql`. No sale and no count is deleted.

## Days already wrong
`01_conferir_dias_antigos.sql` (read only) lists them. They are fixed one by one in the report ("Dinheiro, toque
p/ ajustar") with what the seller says. A bank Pix near a sale of the same value is a hint, never a proof.
