# VANT Quick — homologation approved, stable reference and gradual release

## 1. Homologation (Rick, 28/11/2026 17:40 BRT)

Approved on Rick's iPhone, homologation account only, build **1.0.0 (33)**:
VANT Quick interactive (lock screen buttons, widgets small/medium/large, DEFCON Quick) and the
Dynamic Island (block revenue equal to the lock screen, fix of PR #401).

**Stable reference** — do not change, rebuild from here:

| What | Value |
|---|---|
| Build | iOS 1.0.0 (33), TestFlight only, uploaded 28/11/2026 20:31 UTC (GitHub run 46186502687) |
| Code | `main` at `108286e` (merge of PR #401), frozen in branch `estavel/vant-quick-b33` (never push to it) |
| Server | migrations up to `20261129100000` applied; edge function `vant-quick` v2 |
| Frozen | VANT Quick design and scope (Rick, 28/11): only fixes, no new behaviour |

A TestFlight build expires 90 days after upload (about 26/02/2027).

## 2. What "releasing an account" switches on

One row in `defcon_persistencia_contas` (ADR 0001), the same switch the homologation account uses.
It turns on **two things at once**:

1. the DEFCON ledger for the account's **next** sessions, on every device (iPhone, Android, web);
2. VANT Quick interactive — visible only on builds **>= 31** (today: TestFlight only).

So a wave is gated by the ledger's shadow mode, not only by VANT Quick.

## 3. Gates before any wave (enforced by `vant_quick_liberar_onda`)

- Shadow mode approved (`defcon_sombra_aprovacao`): at least 3 measured days and 30 sessions,
  zero unexplained divergences, last measurement at most 2 days old. The nightly measurement
  started on 28/11; the first runs at 03:13 BRT on 29/11, so the gate can open on **01/12** at the
  earliest.
- Eligible account: Pro now, not a test account, never switched on or blocked, DEFCON used on at
  least one day of the last 14. On 28/11: 57 Pro accounts, 42 with DEFCON in the last 7 days.
- At most 25 accounts per wave; dry run unless `p_confirmar = true`; Rick authorizes each wave.

## 4. Proposed waves

| Wave | Who | Watch before the next |
|---|---|---|
| 1 | 5 Pro accounts, chosen by Rick (those who accept the TestFlight invite) | 2 DEFCON days |
| 2 | up to 15 more | 3 DEFCON days |
| General | every eligible Pro | **only with Rick's authorization** |

To advance: `vant_quick_liberacao_resumo()` with zero unexplained conflicts, the shadow gate still
open, and no complaint from the wave. Any doubt: `vant_quick_recolher_onda(n, true)`.

## 5. Distribution: who can actually see VANT Quick

The server switch does not install anything. A Pro customer sees VANT Quick only with build >= 31:

- **TestFlight, external group** (no new build): build 33 goes through Apple's *beta* review
  once. That is separate from the App Store review of build 29, which stays untouched.
- **App Store**: once 1.0.0 (build 29) is approved, the next App Store version must be **1.0.1** or
  higher, and build 33 is stamped 1.0.0. Shipping VANT Quick in the App Store therefore needs one
  build of the **same code** (branch `estavel/vant-quick-b33`) with only the version number raised.
  If build 29 is rejected instead, build 33 can be submitted as 1.0.0.

An Android or web account in a wave gets only the ledger (no visible change, guarded by ADR 0001).

## 6. Rollback

`vant_quick_recolher_onda(n, true)`: ledger off for the next sessions, VANT Quick blocked, iPhone
credentials revoked. Sessions already in the ledger stay there for good, so nothing VANT Quick
registered can be erased by an old client. No sale, stock, ranking or financial result is touched.

When a member stops being Pro, the daily job (`vant-quick-plano`, 03:41 BRT) pauses only VANT Quick
and resumes it when the plan comes back; the ledger stays on. A manual block of a wave member is done
with `vant_quick_recolher_onda`, which the daily job never lifts.
