# Sale feedback, end of block and VANT Quick states (09/12/2026)

Rick's request of 09/12: a short sound and a light haptic when a sale is saved, a different sound,
haptic and notification when a block ends, and the fix of VANT Quick staying on "DEFCON ATIVO" at 0:00.
Nothing here is in production until the PR is merged, the migration applied and a new build sent
(each one needs Rick's authorization).

## Cause of the 0:00 bug (proved by reading the code and by Swift tests 16b / 16d)

The Live Activity (lock screen, Dynamic Island) is only redrawn when someone updates it. Only the app
moves the DEFCON (block report → break → next block) and iOS suspends the app when the phone locks.
The state's "stale date" was 15 min **after** the block's end and the view did not read it. So at 0:00
nothing happened: the header stayed "DEFCON ATIVO" and the sale buttons kept working. The home screen
widget had the same gap (no timeline entry at the block's end). And the server accepted a sale from the
lock screen for as long as the app had not closed the block, so it landed in the ended block.

Fix, with official iOS APIs only (no background execution, no push):

| Piece | Before | Now |
|---|---|---|
| Live Activity stale date | block's end + 15 min, ignored by the view | the end of what is counting down; iOS redraws at that instant and the view asks `QuickEstado.momento` |
| Header | "DEFCON ATIVO" / "DEFCON EM PAUSA" | + "BLOCO N CONCLUÍDO", "INTERVALO", "PRÓXIMO: BLOCO N+1", "DEFCON ENCERRADO" |
| Home screen widget | redrawn every 15 min | + a timeline entry at the block's end ("● BLOCO CONCLUÍDO", 0:00, buttons dimmed) |
| Server (`vant_quick_executar`) | accepted while `timer_status = 'running'` | refuses with `bloco_concluido` once the block's hour is over (10 s of tolerance); nothing is written |
| DEFCON ended | activity removed at once | shows "DEFCON ENCERRADO" with the day's result, leaves by itself after 10 min |

Block counting did not change: blocks are still closed and advanced only by the app, with its rules.

## Scenarios Rick asked for

"Auto" = covered by an automated test in this PR. "iPhone" = needs a real device (TestFlight build):
sound, haptics, lock screen and notifications cannot run in CI.

| # | Scenario | Auto | iPhone: what to see |
|---|---|---|---|
| 1 | Sale online | `feedback-venda.test.ts` (sound + haptic once, after the save) | chime + light tap right after the sale appears |
| 2 | Sale offline (airplane mode) | same code path: the sale is announced when it is kept in the phone's queue | same chime with no internet |
| 3 | Sales in a row | "vendas seguidas: cada uma tem o seu aviso" | one chime per sale, none lost |
| 4 | Sync without repeated feedback | "a MESMA venda avisada de novo fica em silêncio" + "o código de sincronização nunca chama o feedback" | turn the internet back on: no sound while it syncs |
| 5 | Phone locked | Swift 16b/16d (state flips at 0:00), 18a (notification at the block's end) | lock before 0:00: at 0:00 the notification arrives and the lock screen says "BLOCO N CONCLUÍDO" |
| 6 | App in the background | same as 5 | same as 5, from the home screen; Dynamic Island shows 0:00 |
| 7 | Silent mode | — (decided by iOS) | no sound anywhere; haptics still play in the app; the notification arrives silent |
| 8 | Block ended without internet | Swift 18a (the notification is local, scheduled at the block's start) | airplane mode + locked: notification and "BLOCO N CONCLUÍDO" still arrive |
| 9 | Pause and resume | Swift 18e/18g, 17c/17d; SQL C1/C2 | pause: no notification at the old time; resume: it arrives at the new end |
| 10 | DEFCON ended early | Swift 18e, 16k; `use-espelho-quick.test.tsx` | "DEFCON ENCERRADO" on the lock screen, no block notification afterwards |
| 11 | Transition to the next block | Swift 16g/16h, 17b; SQL D1/D2 | break counts down to the next block; after opening the app the new block shows "DEFCON ATIVO" with a fresh hour |
| 12 | Sale tapped on the lock screen after 0:00 | SQL B1–B5 | buttons are replaced by "Abra a VANT pra seguir pro bloco N+1"; an old widget still showing buttons gets "Bloco concluído — abra a VANT" |

| 13 | Quick sale kept offline (build 46) before the block's end, synced after it | SQL E1–E7 (accepted, in its block, at its original time, once) | airplane mode, tap a sale on the lock screen at ~0:10 left, wait for 0:00, internet back, open the VANT: the sale is in the block where it was tapped |
| 15 | Quick tap after 0:00 WITHOUT a connection | Swift 21b/21c, SQL F2–F6 | airplane mode, wait for 0:00, tap a sale on the home screen widget: "Bloco concluído — abra a VANT", and nothing appears later in "vendas guardadas" |
| 14 | Notification money with sales still on the phone | Swift 20a–20l | airplane mode, sell in the app and on the lock screen, lock: the notification's total includes both and says how much is "ainda no aparelho" |

Automated totals of the consolidated version (`release/proxima-versao`, PR #467): see the PR for the
numbers of the last commit. When this was written: preflight 264 files / 1864+ tests; SQL 1919 ok,
0 failures (case 93 has 22 checks); iPhone package 305 files with no web-only file and no legacy X1
money code; plain-Swift checks in `ios/VantQuickTestes/main.swift` sections 16–20 (43 from this work)
run on the Mac runner together with the compile of the app and the VANT Quick extension.

## Consolidated version: how this lives with the offline queue of build 46

- **Two server doors.** A live tap goes to `vant_quick_executar` (refused once the block's hour is
  over). A sale the phone kept without a connection goes to `vant_quick_sincronizar`, which the new
  refusal does not touch: it is written at its original time, in its own block, once. So a
  legitimate sale tapped before the end and synced later is never rejected (SQL E2–E7).
- **Fixed here (bug of build 46):** the phone sends back the block NUMBER the panel gave it (from 1)
  and the SQL writes by block INDEX (from 0), so a kept sale landed in the NEXT block (and a sale of
  the last block pointed to a block that does not exist). The edge function `vant-quick` now converts
  it. It needs to be published (Rick); once published it also fixes builds 46/47 already installed.
  Sales already written in the wrong block are not touched.
- **Notification money.** The lock screen of an account with the buttons shows the server's figure.
  The notification now uses the most recent the phone has: the larger of the server's and the app's
  own figure for that session and block, plus the quick sales still kept on the phone ("R$ 175,00 no
  bloco (R$ 55,00 ainda no aparelho)"). Every sale, kept sale and sync reschedules it.
- **Decided by Rick on 09/12: the same rule with or without a connection.** After 0:00 nothing new
  is registered by the Quick.
  - New build: a tap that gets no answer from the server after the block's hour is no longer kept on
    the phone; the seller reads "Bloco concluído — abra a VANT" (also during the break and with the
    block report open). A tap during a pause is treated as before.
  - Older builds (46/47) that already kept such a sale: the server never writes it, in the ended
    block or in the next one. It goes to the existing review table (`vant_quick_revisao`, motive
    `bloco_concluido`) with all its data and stays on the phone as "precisa de revisão".
    Migration `20261209140000_vant_quick_guardada_apos_bloco.sql`. 1 minute of tolerance (the time
    comes from the phone's clock).
  - A sale tapped INSIDE the hour and synced later is still written in its block (SQL E2–E7).
  - Tests: Swift 21a–21j, SQL F1–F7.

## iOS limits (not VANT bugs)

- **No custom haptic and no app sound from the lock screen.** A tap on the Live Activity runs in the
  background, where iOS plays neither audio nor haptics for the app. The official route is the Live
  Activity *alert*: it plays the sale sound (and the system's own vibration) and briefly lights the
  screen / expands the Dynamic Island. Turned off by "Sons" in Configurações.
- **Home screen widget tap:** a widget cannot play a sound. The sound comes from the same Live Activity
  alert, so it needs the DEFCON's Live Activity to be on.
- **The next block does not start by itself with the app closed.** iOS does not run the app at 0:00.
  The block report, the break and the next block start when the seller opens the VANT; the
  notification and the lock screen say so. The notification text therefore never promises a time.
- **The notification's haptic and sound follow the phone** (silent switch, Focus, notification
  settings). If the seller denies notifications, only the lock screen changes at 0:00.
- **The block's money in the notification** is the block's at the last update before the end (every
  sale reschedules it). A sale that only another phone made after that is not in the text.
- **A Live Activity lives 8 hours at most** (iOS). A longer DEFCON gets a new one the next time the
  app updates it.
- **Coming back to the app after the block ended:** the notification already played the block's sound,
  so the app only vibrates with the block report (no second sound). If the app is opened within 5 s of
  0:00 both can play.
- **Haptics in the app** follow the phone's "System Haptics" switch; iPads have no haptic engine.
- **Android, phone locked at the block's end:** not in this PR (see below).

## Would be VANT bugs (report them)

- sound or haptic before the sale shows in the total, or two sounds for one sale;
- any sound when the internet comes back and the queue syncs;
- "DEFCON ATIVO" at 0:00 on a build that has this PR;
- a block-end notification after a pause, after the DEFCON was ended, or twice for the same block;
- a sale accepted from the lock screen more than 10 s after 0:00.

## Left out on purpose (recorded, not done)

- **Android: block-end notification with the phone locked.** It needs a native notification plugin
  (new dependency, a new permission prompt on Android 13+ and a Play listing review). In this PR Android
  gets the sale and block-end sound and vibration with the app open. To be decided by Rick.
- **Edge function `vant-quick`:** the new refusal goes out as HTTP 400 (the function forwards any motive
  it does not list). The iPhone treats every answer below 500 as a refusal, so nothing needs publishing.

## Rollout order (consolidated version)

Nothing below was done. Each step needs Rick.

1. Apply the migrations, in order: `20261205170000` (#453), `20261209120000_vant_quick_bloco_concluido`
   (#464) and `20261209130000_metas_hierarquia` (#465), then `20261209140000_vant_quick_guardada_apos_bloco`.
   The Quick ones are safe before the new build: builds already installed show the refusal as
   "Não registrada" and keep a reviewed sale as "precisa de revisão".
2. Publish the edge function `vant-quick` from the merged commit (block number → index).
3. Merges, in the order of PR #467.
4. Only with authorization: new iOS build, then the device checks above.
