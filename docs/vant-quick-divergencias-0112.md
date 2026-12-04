# VANT Quick — the two day-total divergences of 01/12/2026

Shadow mode (`defcon_sombra`, measured every night) compares the day total the session kept
(`challenge_sessions.total_sold`) with the sum of the sales recorded one by one (`defcon_sales`).
On 01/12 two sessions did not match. **Neither is a VANT Quick session**: both are old-app
sessions (`totais_servidor = false`), where the phone adds up the day and writes the total.
The 16 server-total (Quick) sessions measured from 30/11 to 02/12 matched on every item.

| Session | Seller | Day total kept | Sales recorded | Difference | Status |
|---|---|---|---|---|---|
| `7fcc1919` | `dc24acfc` | R$ 622 | R$ 578 (37 rows) | +R$ 44 | abandoned |
| `9b3d8b11` | `93d72d11` | R$ 630 | R$ 677 (57 rows) | −R$ 47 | abandoned |

## `7fcc1919` — three sales counted in the total but never recorded one by one

Block 0 says 13 sales / R$ 206; only 10 rows / R$ 162 exist. Blocks 1–3 match exactly.
So 3 sales (R$ 44) entered the phone's counter without their row reaching the server: a sale typed
while offline or a failed insert. The blocks and the day total agree with each other (R$ 622);
only the individual rows are short.

## `9b3d8b11` — repeated taps and tips recorded as rows, a counter that disagrees

- Block 3: 19 rows / R$ 220 against a block counter of 7 / R$ 84. Five Pix of R$ 12 were written
  between 15:28:46 and 15:28:56, two seconds apart — repeated taps or retries.
- Block 4: 23 rows / R$ 255 against 16 / R$ 194, including two tips (`gorjeta`, R$ 3 and R$ 10).
- Three different numbers for the same day: rows R$ 677, blocks R$ 480, day total R$ 630.

The old app keeps three copies of the same money (rows, block counters, day total) and writes each
from the phone; a retry, an undo or an offline gap can change one copy and not the others.

## What this means for the gate

These divergences show the old app's copies drift; they say nothing about Quick, where the server
derives the block and day totals from the ledger. Since 03/12 (`20261203150000_vant_quick_criterio_separado.sql`):

- the gate for widening Quick (`vant_quick_sombra_ok`) is decided by `vant_quick_aprovacao`:
  server-total sessions only (>= 30 over >= 3 days, zero unexplained divergences on total, block
  money, block sales and block approaches) **and real use of the native buttons** (>= 10 sessions
  with a registration from the widget / Live Activity, from >= 3 accounts) — no use is never read
  as stability;
- the old app is still measured every night by `defcon_sombra_aprovacao`, unchanged, and reported
  next to the gate under `legado`.

Known limit: a sale from a native button is not tagged with its origin in `defcon_sales` (only
approaches carry `origem`), so the native-use criterion counts approaches registered from the
widget / Live Activity. Tagging sales too would need a column on a financial table — a separate,
explicitly authorised change.
