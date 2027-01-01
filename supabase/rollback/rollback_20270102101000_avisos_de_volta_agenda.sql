-- The round as it was before the "call back" notices. Run BEFORE rollback_20270102100000.
select cron.schedule('comeco-avisos', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://qbcsjsdwjjpybvzbxszi.supabase.co/functions/v1/comeco-avisos',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type','application/json','x-orbis-cron',(select token from public.painel_tokens where nome = 'cron')))
   where exists (select 1 from public.comeco_combinados where push_endpoint is not null)
      or not exists (select 1 from public.comeco_chave);
$$);
