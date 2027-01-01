-- Same round of 5 minutes, now also when there is somebody to call back. Apply LAST: only after the
-- comeco-avisos function that reads volta_avisos_pegar is published. Same name = replaces the old one.
select cron.schedule('comeco-avisos', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://qbcsjsdwjjpybvzbxszi.supabase.co/functions/v1/comeco-avisos',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type','application/json','x-orbis-cron',(select token from public.painel_tokens where nome = 'cron')))
   where exists (select 1 from public.comeco_combinados where push_endpoint is not null)
      or exists (select 1 from public.volta_avisos where push_endpoint is not null)
      or not exists (select 1 from public.comeco_chave);
$$);
