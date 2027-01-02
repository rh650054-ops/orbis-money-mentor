# Whoever sold and was left out of the month's ranking (02/01/2027)

Order, with Rick's yes:

1. `01_conferir.sql` (read only): who enters and with how much, recalculated now.
2. `supabase/migrations/20270102150000_ranking_entra_com_a_venda.sql`: from here on the sale itself creates the row.
3. `02_entrar.sql`: one row for each seller of step 1, and the positions.
4. `01_conferir.sql` again: zero rows.

Undo: `supabase/rollback/rollback_20270102150000_ranking_entra_com_a_venda.sql`, then `03_desfazer_entrada.sql` with the ids of step 3.
