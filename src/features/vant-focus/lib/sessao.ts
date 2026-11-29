import { esperaDoPedido } from "./regras";

/* State of VANT Focus inside ONE working day (the DEFCON journey), on this phone: how many access
   requests were made (the next wait grows), the wait running now, and whether the emergency exit was
   used. Kept per account + DEFCON day (Rick, 19:20: the count lasts the whole journey, lunch
   included): a lunch pause, a reopened app, an offline session that gets its id later, never reset
   it; the next day starts again at 5 s. Closing the sheet never skips a wait. */
export interface SessaoFoco { pedidos: number; esperaAte: number | null; emergencia: boolean }
/** The key of the journey: the account and the DEFCON's own day (today when it has none yet). */
export function jornada(conta: string, diaDoDefcon: string | null | undefined, hoje: string): string {
  return `${conta}:${diaDoDefcon || hoje}`;
}

const VAZIA: SessaoFoco = { pedidos: 0, esperaAte: null, emergencia: false };
const chave = (sessao: string) => `orbis_focus_sessao:${sessao}`;

export function lerSessao(sessao: string | null | undefined): SessaoFoco {
  if (!sessao) return VAZIA;
  try {
    const v = JSON.parse(localStorage.getItem(chave(sessao)) ?? "null") as Partial<SessaoFoco> | null;
    return v ? { pedidos: Number(v.pedidos) || 0, esperaAte: typeof v.esperaAte === "number" ? v.esperaAte : null, emergencia: v.emergencia === true } : VAZIA;
  } catch { return VAZIA; }
}

export function gravarSessao(sessao: string | null | undefined, s: SessaoFoco) {
  if (!sessao) return;
  try { localStorage.setItem(chave(sessao), JSON.stringify(s)); } catch { /* private mode: only for this visit */ }
}

/** Whether VANT Focus turns on with the DEFCON (the seller's switch), per account. Default: on. */
const chaveLigado = (conta: string) => `orbis_focus_ligado:${conta}`;
export function focoLigado(conta: string | null | undefined): boolean {
  if (!conta) return false;
  try { return localStorage.getItem(chaveLigado(conta)) !== "0"; } catch { return true; }
}
export function definirFocoLigado(conta: string, v: boolean) {
  try { localStorage.setItem(chaveLigado(conta), v ? "1" : "0"); } catch { /* only for this visit */ }
}

/** Starts the wait of a new request unless one is already running or done and unused. */
export function abrirPedido(s: SessaoFoco, agora = Date.now()): SessaoFoco {
  if (s.esperaAte !== null) return s;
  const pedidos = s.pedidos + 1;
  return { ...s, pedidos, esperaAte: agora + esperaDoPedido(pedidos) * 1000 };
}
