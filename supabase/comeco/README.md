# The new start: from the plan to the subscription

Asked by Rick from 25/12 to 27/12/2026 ("Perfeito, pode subir"). New accounts only, except the ranking
race, which is for everybody.

## Rule of the free days
The 3 free days count from the marked day, never past 7 days after the sign-up:
`trial_end = min(marked day + 2, sign-up + 7)`, until 23:59 in Brasília. `trial_start` = eve of the marked
day, so the CRM follows by itself. "Agora", "ainda não sei" and skipping keep the sign-up rule.
Whoever never sold gets one extra day, once per account (`comeco_dia_extra`).

## The way
1. `ComecoNovo`: product and price -> plan (month, days, hour) -> now / tomorrow / another day -> notice -> home screen.
   Closed in the middle: opening Início goes back to the step where it stopped (`lib/retomar.ts`, 29/12), until it is
   finished, skipped with "Pular" or the first sale. Until that sale the DEFCON asks for the plan's daily value (`20261229100000`).
2. Practice run with three balloons. "Agora" goes on into the real DEFCON; the others see the closing with example numbers.
3. Closing (`FimDoDefcon`): costs -> ranking race -> report with "Sobrou no seu bolso" -> `DepoisDoDia`.
4. `telaDepoisDoDia`: day 1 = list of day 2; end of the 2nd day with sales = best hour and the main offer;
   last free day = reminder. At most one screen a day.
5. Início: "Seu dia" (`SeuDiaCard`) in the place of "Missão do dia".
6. Notices (`comeco_avisos_pegar`, every 5 min): eve, marked hour, reminder 1 h later, each free day, 3 days after the end.

## Switches (`comeco_config`, no publishing needed)
- `ligado` / `desde`: the new start and the offers, for accounts created from `desde` on.
- `ranking_animado`: the race.

## Order to turn on
1. `20261226100000`, `20261226101000`, `20261227160000`, `20261227193000`. Everything still off.
2. Publish `comeco-avisos` (no JWT: it checks the cron header itself), then `20261226102000`. The first
   round makes the notice key; `comeco_config.vapid_publica` gets filled.
3. Publish the site.
4. `update comeco_config set ligado = true, desde = now(), ranking_animado = true`.

## Way back
- Seconds: `update comeco_config set ligado = false, ranking_animado = false`. Dates already promised stay.
- Complete: rollback files `20261227160000`, `20261226102000`, `20261226101000`, `20261226100000`, in this order.

## Not changed
Hotmart, Apple and Google, partners' commissions, whoever is already in the test.

# Calling back whoever stopped selling (01/01/2027, asked by Rick: "Programar")

Subscribers only. Off by default: `comeco_config.avisos_de_volta`.

- 3rd and 7th **working** day without a sale: two calls per pause, at the hour the person usually starts. A day off never counts.
- Início shows a card from the 3rd day on, with or without the notice. It opens `/volta`: today, another day or "dei uma parada".
- A marked day silences until that day; "dei uma parada" silences until the next sale, which clears everything by itself.
- Turning it on never calls whoever stopped long ago (exactly the 3rd and the 7th day). They only see the card.
- The notice reaches only who accepted it: in the start, at the end of a day with sales (asked once per phone, subscribers only), when marking the day to come back, or in Configurações. Never inside the store apps.

Order to turn on: `20270102100000` -> publish `comeco-avisos` -> `20270102101000` -> publish the site -> `update comeco_config set avisos_de_volta = true where id`.
Way back in seconds: `update comeco_config set avisos_de_volta = false where id`. Complete: the two rollback files, `...101000` first.
