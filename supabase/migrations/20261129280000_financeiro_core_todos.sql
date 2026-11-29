-- ============================================================================================
-- VANT Financial Core for every account (Rick, 29/11/2026 16:55 and 17:27: "publique para todos,
-- com possibilidade de rollback"). Every existing account and every new one is released.
-- What a release does (unchanged since E4): products start their stock cost from the cost known
-- today, marked ESTIMATED ("inicial_estimado"); new merchandise purchases stop going into the day
-- cost (they are stock). Ranking, prizes, Missão Lucro and VANT Quick do not read any of this.
-- Rollback (everyone back to the old card, no data lost):
--   drop trigger if exists profiles_financeiro_core on public.profiles;
--   delete from public.financeiro_core_contas where observacao in ('todos, 29/11', 'novo cadastro');
-- ============================================================================================

insert into public.financeiro_core_contas (user_id, observacao)
select u.id, 'todos, 29/11' from auth.users u
on conflict (user_id) do nothing;

update public.products p set custo_estoque = p.cost, custo_estoque_origem = 'inicial_estimado', custo_estoque_em = now()
 where p.custo_estoque is null and coalesce(p.cost, 0) > 0
   and exists (select 1 from public.financeiro_core_contas c where c.user_id = p.user_id);

-- a new account is released when its profile is created
create or replace function public.financeiro_core_novo_cadastro() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.financeiro_core_contas (user_id, observacao) values (new.user_id, 'novo cadastro') on conflict (user_id) do nothing;
  return new;
exception when others then return new;  -- never blocks a sign-up
end $$;
revoke all on function public.financeiro_core_novo_cadastro() from public, anon, authenticated;
drop trigger if exists profiles_financeiro_core on public.profiles;
create trigger profiles_financeiro_core after insert on public.profiles
  for each row execute function public.financeiro_core_novo_cadastro();
