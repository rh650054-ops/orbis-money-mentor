-- The round that calls whoever marked today. Apply LAST: only after the comeco-avisos function is
-- published with its secret and comeco_config.vapid_publica is filled in.
select cron.schedule('comeco-avisos', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://qbcsjsdwjjpybvzbxszi.supabase.co/functions/v1/comeco-avisos',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type','application/json','x-orbis-cron',(select token from public.painel_tokens where nome = 'cron')))
   where exists (select 1 from public.comeco_combinados where dia = (now() at time zone 'America/Sao_Paulo')::date and push_endpoint is not null);
$$);
