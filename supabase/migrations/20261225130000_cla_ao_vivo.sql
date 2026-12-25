-- Clã in the Foco (Rick, 25/12/2026: "não precisa competir com outras pessoas e sim competir contra o seu clã",
-- the same way the group X1 shows it): who sold how much TODAY, only for people of the same clan.
-- Changes one rule of step 1: members now see each other's total of the day. Past days stay private
-- (cla_painel is untouched). Reads the same source as the ranking (cla_vendas). Nothing existing changes.
-- Rollback: supabase/rollback/rollback_20261225130000_cla_ao_vivo.sql
create or replace function public.cla_ao_vivo()
returns table(user_id uuid, nome text, avatar text, eu boolean, na_rua boolean, total numeric)
language sql stable security definer set search_path to 'public' as $$
  with m as (select x.user_id, x.criado_em from public.cla_membros x
              where auth.uid() is not null and public.cla_modo() <> 'off' and x.cla_id = public.cla_de(auth.uid()) and x.saiu_em is null),
  v as (select w.user_id, sum(w.valor) valor from public.cla_vendas((select array_agg(m.user_id) from m), public.cla_hoje(), public.cla_hoje()) w group by 1)
  select m.user_id, coalesce(p.nickname, 'Vendedor'), p.avatar_url, m.user_id = auth.uid(),
         exists (select 1 from public.challenge_sessions s where s.user_id = m.user_id and s.date = public.cla_hoje() and s.status = 'active'),
         coalesce(v.valor, 0)
    from m left join v on v.user_id = m.user_id left join public.profiles p on p.user_id = m.user_id
   where m.user_id = auth.uid() or not coalesce(p.ranking_hidden, false)
   order by coalesce(v.valor, 0) desc, m.criado_em $$;
revoke all on function public.cla_ao_vivo() from public, anon;
grant execute on function public.cla_ao_vivo() to authenticated;
