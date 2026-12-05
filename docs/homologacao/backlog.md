# Backlog of the homologation (build 46 → 47)

Recorded by decision of Rick; not part of the current homologation.

| Item | Detail | Status |
|---|---|---|
| Orphan sales (historical) | 66 sales left by "Reiniciar o dia" before 05/12 (Nov–Dec): Sand 41 (R$ 1.785), Zeck 15 (R$ 180), Rick 8 (R$ 295), Davi 2 (R$ 28). Rick, 05/12: **keep intact**, no removal. New restarts no longer leave orphans (#446). | backlog |
| Days 01–03/12 reconciled by the old rule | `daily_sales` of 7 released accounts differs from the Core there (old reconciliation; e.g. Davi +R$ 829). Core screens show the Core rule; correcting `daily_sales` would change historical rows. | backlog (needs Rick) |
| Nightly reconciliation of days < 04/12 | the nightly pass still revises the last 6 days, applying the old rule to days before 04/12 (7 day rows touched on 05/12). | backlog |
| Recurring payers (resellers) | "recorrente" Pix are dropped silently; proposal: send them to the review queue + an approval screen. | backlog |
| Discard-test-day flow (architecture C) | a proper "this day was a test" action. | backlog |
| Play Console declaration for the Focus permissions | before a public Android release. | backlog |
| Stale comment at the top of 20261204190000 (xcod first) | text only. | backlog |
| Old lint warnings | 0 errors; warnings only. | backlog |
