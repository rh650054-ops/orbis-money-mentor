-- Attribution reads affiliate codes through ref_limpo (Rick, 04/12/2026, authorised).
-- orbis_atribuicao decides the origin of a sign-up from the Hotmart coupon, the link stored on the
-- profile, the lead's e-mail or the lead's WhatsApp. It compared codes with upper(trim()), so a
-- code with an invisible character (U+2060 glued by some apps when the link is copied) matched no
-- partner. Checked in production before this change: the new reading changes exactly ONE sign-up
-- (no origin -> ALEFF59, proof "link": the profile was created through ALEFF59's link), with no
-- purchase and a partner commission of R$ 0 — no commission, value or history changes.
-- Same body as production's view; only the five code reads go through public.ref_limpo.
-- Rollback: re-create the view with upper(trim(both from ...)) instead of upper(public.ref_limpo(...)).

create or replace view public.orbis_atribuicao as
 WITH codes AS (
         SELECT upper(public.ref_limpo(parceiros.code)) AS code
           FROM parceiros
        ), cupom AS (
         SELECT DISTINCT ON (he.user_id) he.user_id,
            upper(public.ref_limpo(COALESCE(NULLIF(((((he.payload -> 'data'::text) -> 'purchase'::text) -> 'offer'::text) ->> 'name'::text), ''::text), NULLIF(he.afiliado_codigo, ''::text), NULLIF(he.origem_src, ''::text)))) AS code
           FROM hotmart_eventos he
          WHERE ((he.user_id IS NOT NULL) AND (upper(public.ref_limpo(COALESCE(NULLIF(((((he.payload -> 'data'::text) -> 'purchase'::text) -> 'offer'::text) ->> 'name'::text), ''::text), NULLIF(he.afiliado_codigo, ''::text), NULLIF(he.origem_src, ''::text)))) IN ( SELECT codes.code
                   FROM codes)))
          ORDER BY he.user_id, he.recebido_em
        ), perfil AS (
         SELECT p.user_id,
            upper(public.ref_limpo(p.origem_ref)) AS code
           FROM profiles p
          WHERE (upper(COALESCE(public.ref_limpo(p.origem_ref), ''::text)) IN ( SELECT codes.code
                   FROM codes))
        ), por_email AS (
         SELECT DISTINCT ON (p.user_id) p.user_id,
            upper(public.ref_limpo(l.ref)) AS code
           FROM (profiles p
             JOIN leads l ON ((lower(TRIM(BOTH FROM l.email)) = lower(TRIM(BOTH FROM p.email)))))
          WHERE ((COALESCE(p.email, ''::text) <> ''::text) AND (upper(COALESCE(public.ref_limpo(l.ref), ''::text)) IN ( SELECT codes.code
                   FROM codes)))
          ORDER BY p.user_id, l.created_at
        ), fone_lead AS (
         SELECT orbis_fone_chave(l.whatsapp) AS chave,
            upper(public.ref_limpo(l.ref)) AS code
           FROM leads l
          WHERE ((upper(COALESCE(public.ref_limpo(l.ref), ''::text)) IN ( SELECT codes.code
                   FROM codes)) AND (orbis_fone_chave(l.whatsapp) IS NOT NULL))
          GROUP BY (orbis_fone_chave(l.whatsapp)), (upper(public.ref_limpo(l.ref)))
        ), fone_unico AS (
         SELECT fone_lead.chave,
            min(fone_lead.code) AS code
           FROM fone_lead
          GROUP BY fone_lead.chave
         HAVING (count(DISTINCT fone_lead.code) = 1)
        ), por_fone AS (
         SELECT p.user_id,
            f.code
           FROM (profiles p
             JOIN fone_unico f ON ((f.chave = orbis_fone_chave(COALESCE(NULLIF(p.phone, ''::text), p.whatsapp_public)))))
        ), equipe AS (
         SELECT p.user_id
           FROM (profiles p
             JOIN admin_access a ON ((regexp_replace(COALESCE(a.cpf, ''::text), '\D'::text, ''::text, 'g'::text) = regexp_replace(COALESCE(p.cpf, ''::text), '\D'::text, ''::text, 'g'::text))))
          WHERE (a.enabled AND (regexp_replace(COALESCE(p.cpf, ''::text), '\D'::text, ''::text, 'g'::text) <> ''::text))
        ), tudo AS (
         SELECT cupom.user_id,
            cupom.code,
            'cupom'::text AS prova,
            1 AS pri
           FROM cupom
        UNION ALL
         SELECT perfil.user_id,
            perfil.code,
            'link'::text AS text,
            2
           FROM perfil
        UNION ALL
         SELECT por_email.user_id,
            por_email.code,
            'e-mail'::text AS text,
            3
           FROM por_email
        UNION ALL
         SELECT por_fone.user_id,
            por_fone.code,
            'whatsapp'::text AS text,
            4
           FROM por_fone
        )
 SELECT DISTINCT ON (user_id) user_id,
    code,
    prova
   FROM tudo
  WHERE ((COALESCE(code, ''::text) <> ''::text) AND (NOT (user_id IN ( SELECT equipe.user_id
           FROM equipe))))
  ORDER BY user_id, pri;
