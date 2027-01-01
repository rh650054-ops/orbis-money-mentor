-- Rollback of 20270101120000_cofre_mes_blindado.sql. Nobody loses what they marked: saved_amount and current_amount were
-- never changed by the vault. Only the choice of the account and the waiting list go away.
drop trigger if exists trg_cofre_marca_conta on public.planned_bills;
drop trigger if exists trg_cofre_marca_objetivo on public.financial_goals;
drop function if exists public.financas_cofre_marca_automatica(), public.financas_cofre_ciente(numeric, numeric), public.financas_cofre_marcar(numeric, text),
  public.financas_cofre_escolher(text, uuid), public.financas_cofre(), public.financas_cofre_saldo(text, uuid);
drop table if exists public.financas_cofre_marcas, public.financas_cofre;
