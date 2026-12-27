-- The round that calls whoever marked today. Apply LAST: only after the comeco-avisos function is
-- published. Its first round makes the notice key.
select cron.schedule('comeco-avisos', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://qbcsjsdwjjpybvzbxszi.supabase.co/functions/v1/comeco-avisos',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type','application/json','x-orbis-cron',(select token from public.painel_tokens where nome = 'cron')))
   where exists (select 1 from public.comeco_combinados where push_endpoint is not null)
      or not exists (select 1 from public.comeco_chave);  -- the first round only makes the key
$$);
