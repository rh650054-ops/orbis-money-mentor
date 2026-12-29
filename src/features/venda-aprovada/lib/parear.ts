/* "Venda anotada" → "venda aprovada" (Rick, 17/12/2026, TEST ONLY).
 *
 * A Pix sale the vendor taps in the Foco is "anotada" until a Pix of the same value lands in the
 * bank (Open Finance). Then it shows as "aprovada" and the app plays the plim-plim.
 *
 * The pairing is a SCREEN HINT ONLY. Nothing is written: no daily_sales, calote, ranking or history
 * changes. The bank gives no link between a Pix and a sale (the payer's CPF is discarded), so the
 * only evidence is value + time. Rules, all of them needed:
 *   - exact same value (to the cent);
 *   - the Pix landed no earlier than 10 min before the tap (vendors tap after the customer pays)
 *     and no later than 6 h after it;
 *   - each Pix approves one sale, each sale is approved by one Pix;
 *   - oldest waiting sale first (two R$ 20 sales + one R$ 20 Pix → the earlier sale is approved).
 * So "aprovada" means "a Pix of this value arrived after this sale", not "this customer paid". */

export interface VendaPix { id: string; valor: number; em: string }
export interface PixCaiu { id: string; valor: number; em: string }

export const ANTES_MAX_MS = 10 * 60_000;
export const DEPOIS_MAX_MS = 6 * 60 * 60_000;

const ms = (iso: string) => new Date(iso).getTime();
const centavos = (v: number) => Math.round(v * 100);

/** Sale id → Pix id, for the sales a Pix can approve. */
export function parear(vendas: readonly VendaPix[], pix: readonly PixCaiu[]): Map<string, string> {
  const fila = [...vendas].filter((v) => v.valor > 0 && !Number.isNaN(ms(v.em))).sort((a, b) => ms(a.em) - ms(b.em));
  const caidos = [...pix].filter((p) => p.valor > 0 && !Number.isNaN(ms(p.em))).sort((a, b) => ms(a.em) - ms(b.em));
  const pares = new Map<string, string>();
  for (const p of caidos) {
    const t = ms(p.em);
    const venda = fila.find((v) => !pares.has(v.id) && centavos(v.valor) === centavos(p.valor)
      && t >= ms(v.em) - ANTES_MAX_MS && t <= ms(v.em) + DEPOIS_MAX_MS);
    if (venda) pares.set(venda.id, p.id);
  }
  return pares;
}

/** Sales approved now that were not approved before (these get the plim-plim). */
export function novasAprovadas(antes: ReadonlySet<string>, agora: ReadonlyMap<string, string>): string[] {
  return [...agora.keys()].filter((id) => !antes.has(id));
}

type Linha = { id?: unknown; amount?: unknown; method?: unknown; created_at?: unknown };
/** The Foco's session sales (defcon_sales rows + queued ones) → the Pix sales, in tap order. */
export function vendasPixDaSessao(linhas: readonly unknown[]): VendaPix[] {
  return linhas.flatMap((x) => {
    const l = (x ?? {}) as Linha;
    if (l.method !== "pix" || typeof l.id !== "string") return [];
    const valor = Number(l.amount) || 0;
    const em = typeof l.created_at === "string" ? l.created_at : "";
    return valor > 0 && em ? [{ id: l.id, valor, em }] : [];
  });
}
