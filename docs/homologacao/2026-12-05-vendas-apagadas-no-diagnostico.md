# Sales deleted during the build 46 diagnosis (05/12/2026)

Account: Rick (`79312077-3496-44b0-b543-4c9f81425425`). All deletions went through the undo audit
(`defcon_sales_desfeita` trigger): each row is in `defcon_vendas_desfeitas`, `restaurada_em` empty,
restorable one by one by an admin with `defcon_venda_restaurar(<id>)`. No bank entry
(`auto_detected_sales`) was touched. Rule from 05/12 on (Rick): no direct deletion in production
without his authorization.

| When (BRT) | Sales | Total | Reason | Authorization |
|---|---|---|---|---|
| 05/12 07:33 | 1 (`edb062b9…`, Pix, created 02/12 11:18) | R$ 2.000,00 | test sale left orphan by "Reiniciar o dia"; inflated the Relatório and the DEFCON indicator (R$ 3.071) | Rick: "Os dois mil que coloquei de teste" |
| 05/12 07:44 | 15 (Pix, created 02/12 08:17–14:00, 7 deleted sessions) | R$ 380,00 | test sales of 02/12 left orphan by "Reiniciar o dia" | Rick: "Eram teste, remover" |
| 05/12 07:47 | 6 (Pix R$ 20, created 05/12 07:41–07:42, session `ea3cd367…`, abandoned) | R$ 120,00 | test sales of the homologation that inflated the ranking | Rick: "Teste, remover" |

Total: 22 sales, R$ 2.500,00. Ids:

- R$ 2.000: `edb062b9-773b-492d-a7ee-05cd32cd3978`
- R$ 380: `1f44344d-0c84-49ef-be7d-3e9ce07add22`, `b41c5e31-dd13-483b-bf95-799d38c39e8a`,
  `23d0b468-8d48-49ba-8c28-7a23d9f97f75`, `bceec4ca-0472-41f6-8e70-1e9bad3e82f3`,
  `bbf2d563-9392-4d17-bb05-c2f7d6891246`, `0460fbeb-4fe6-4efb-98c4-d454050b25b4`,
  `124d21f0-df17-448b-898c-2c3b86ce2053`, `57d74498-ed19-41cb-a206-2069dc845f49`,
  `6b0ac6eb-b722-4383-bbaa-67a8b876f897`, `7f4c878b-b3fd-4c3a-aafa-e972a7bc82b4`,
  `cf796599-7221-481e-b93a-b92af3a90faa`, `a8cc36fe-82e1-431b-a9ac-8c7e2666b7d1`,
  `8c326b1e-faa4-418e-b3fd-01b64b54ea78`, `dc622311-83fe-4ad8-9ec3-d753d46f76b8`,
  `860dc77f-ebb1-42b5-a5f1-2d9cd376bf0f`
- R$ 120: `b5445998-dc8f-477a-9d27-c5089044eb77`, `152eb32d-7bf1-4256-9885-e2cc089c19ad`,
  `c018ed5e-009e-4874-b672-271eb8d7b0ea`, `6813ad09-74ca-44aa-9fc9-47c48f56a07c`,
  `ffae8a90-d43f-490a-9d50-8a1315a6c16f`, `88e09c62-0b5f-4737-aead-b8c627c4a384`

Restoring: the R$ 380 and R$ 2.000 sessions no longer exist, so a restored sale comes back without
its session (counted by the Financial Core, not by that day's Dashboard). Restore only if the sale
was real.

Also on 05/12 (by Rick, in the SQL editor): 5 bank Pix approved as sales (resale, Yan and Gustavo,
R$ 1.200) in `banco_entradas_revisao`; reconciliation rewrote 03/12 and 04/12 in `daily_sales`.
