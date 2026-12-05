/* Homologation build 46 (Rick, 05/12/2026, P1-5): the last VALID data of the signed-in account, kept on
   the phone so that without internet the app shows that account's own name, goals and numbers
   (marked as "dados de HH:MM"), never "Bom dia, Vendedor" or an onboarding as if it were new.
   - One key per account: another account never reads it.
   - Only written after a successful load; never overwritten by an empty offline answer.
   - Signing out removes the account's display cache (shared phones), never pending sales. */
import { avisar } from "@/shared/lib/avisar";

const PREFIXO = "vant_cache_";
const chave = (uid: string, nome: string) => `${PREFIXO}${uid}_${nome}`;
/** older than this is not shown: "indisponível" instead */
export const VALIDADE_CACHE_MS = 7 * 24 * 60 * 60 * 1000;

export interface CacheConta<T> { salvoEm: number; dados: T }

export function guardarCacheConta<T>(uid: string, nome: string, dados: T, agora = Date.now()): void {
  try { localStorage.setItem(chave(uid, nome), JSON.stringify({ salvoEm: agora, dados } satisfies CacheConta<T>)); }
  catch (e) { avisar.silencioso("cache-conta: guardar", e); }   // full storage: the app keeps working online
}

export function lerCacheConta<T>(uid: string, nome: string, agora = Date.now()): CacheConta<T> | null {
  try {
    const raw = localStorage.getItem(chave(uid, nome));
    if (!raw) return null;
    const c = JSON.parse(raw) as CacheConta<T>;
    if (typeof c?.salvoEm !== "number" || agora - c.salvoEm > VALIDADE_CACHE_MS) return null;
    return c;
  } catch { return null; }
}

/** Sign-out: this account's display cache goes (pending sales live elsewhere and stay). */
export function apagarCacheConta(uid: string): void {
  try { Object.keys(localStorage).filter((k) => k.startsWith(`${PREFIXO}${uid}_`)).forEach((k) => localStorage.removeItem(k)); }
  catch (e) { avisar.silencioso("cache-conta: apagar", e); }
}

/** A failed load because there is no connection (not a server refusal). */
export function semConexao(erro: { message?: string } | null | undefined): boolean {
  if (!erro) return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return /failed to fetch|network|load failed|internet/i.test(erro.message ?? "");
}

/** "07:42" today, "ontem 21:10", or "03/12 21:10" — when the shown data was last valid. */
export function quandoFoiSalvo(salvoEm: number, agora = Date.now()): string {
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", ...o }).format(salvoEm);
  const dia = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(ms);
  const hora = fmt({ hour: "2-digit", minute: "2-digit" });
  if (dia(salvoEm) === dia(agora)) return hora;
  if (dia(salvoEm) === dia(agora - 86_400_000)) return `ontem ${hora}`;
  return `${fmt({ day: "2-digit", month: "2-digit" })} ${hora}`;
}
