-- 04/12 (Rick): X1 with money is enforced on the SERVER, not only hidden in the store apps.
--
-- Until now the store builds hid the wallet and the stakes (src/shared/lib/x1-loja.ts, #166), but
-- the database accepted a challenge or a room with money from any caller: a modified app, or the
-- web, could still bet. The platform a request says it comes from cannot be trusted, so the rule
-- here does not depend on it: money in X1 is off for every caller until an admin switches it on.
--
-- What it blocks (whatever function or client writes the row):
--   * a challenge or a room created or changed to stakes > 0;
--   * a new deposit: a receipt sent for review (x1_deposit_requests) or a Mercado Pago Pix created
--     by mp-criar-deposito (x1_mp_payments, inserted as 'aguardando' BEFORE the payment exists).
--     A Pix already created and paid still credits: mp-webhook only UPDATES that row.
-- What it leaves alone: points-only X1, every existing row, balances and withdrawals (a seller can
-- still take out what is already in the wallet), and the admin's own moves.
-- Evidence on 04/12: no challenge with money since 03/09/2026, no room with money ever, 2 wallets
-- with R$ 3,00 in total, 0 deposit requests since July.
-- Rollback: update public.x1_settings set dinheiro_ligado = true where id = 1;  (or drop the triggers)

alter table public.x1_settings add column if not exists dinheiro_ligado boolean not null default false;
comment on column public.x1_settings.dinheiro_ligado is 'X1 with money (stakes, deposits). Off = points only for every caller, enforced by triggers.';

create or replace function public.x1_dinheiro_ligado() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select dinheiro_ligado from public.x1_settings where id = 1), false)
$$;
revoke all on function public.x1_dinheiro_ligado() from public, anon, authenticated;

create or replace function public.x1_trava_aposta() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.stakes_amount, 0) > 0
     and (tg_op = 'INSERT' or coalesce(new.stakes_amount, 0) <> coalesce(old.stakes_amount, 0))
     and not public.x1_dinheiro_ligado() then
    raise exception 'x1_so_pontos' using detail = 'X1 com dinheiro está desligado: só pontos.';
  end if;
  return new;
end $$;
revoke all on function public.x1_trava_aposta() from public, anon, authenticated;

create or replace function public.x1_trava_deposito() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.x1_dinheiro_ligado() then
    raise exception 'x1_so_pontos' using detail = 'X1 com dinheiro está desligado: depósitos fechados.';
  end if;
  return new;
end $$;
revoke all on function public.x1_trava_deposito() from public, anon, authenticated;

drop trigger if exists x1_challenges_so_pontos on public.x1_challenges;
create trigger x1_challenges_so_pontos before insert or update of stakes_amount on public.x1_challenges
  for each row execute function public.x1_trava_aposta();
drop trigger if exists x1_salas_so_pontos on public.x1_salas;
create trigger x1_salas_so_pontos before insert or update of stakes_amount on public.x1_salas
  for each row execute function public.x1_trava_aposta();
drop trigger if exists x1_deposit_requests_so_pontos on public.x1_deposit_requests;
create trigger x1_deposit_requests_so_pontos before insert on public.x1_deposit_requests
  for each row execute function public.x1_trava_deposito();
drop trigger if exists x1_mp_payments_so_pontos on public.x1_mp_payments;
create trigger x1_mp_payments_so_pontos before insert on public.x1_mp_payments
  for each row execute function public.x1_trava_deposito();
