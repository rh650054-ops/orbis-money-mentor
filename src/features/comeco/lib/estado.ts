/* What the test remembers, only on this phone. No account, no database. */
import { avisar } from "@/shared/lib/avisar";

export type Passo = "intro" | "fixar" | "ato1" | "ato2" | "ato3" | "dia" | "aviso" | "combinado" | "espera" | "inicio" | "foco" | "treino" | "fim";

export interface EstadoTeste {
  metaMensal: number;
  diasSemana: number;
  horasDia: number;
  data: string | null;
  hora: number | null;
  aviso: "liberado" | "negado" | "sem-suporte" | null;
  agora: boolean; // took "vou vender agora"
  toques: number;
}

export const INICIAL: EstadoTeste = {
  metaMensal: 6000, diasSemana: 6, horasDia: 8, data: null, hora: null, aviso: null, agora: false, toques: 0,
};
const CHAVE = "vant_teste_comeco";

export function lerEstado(): EstadoTeste {
  try {
    const guardado = localStorage.getItem(CHAVE);
    if (guardado) return { ...INICIAL, ...(JSON.parse(guardado) as Partial<EstadoTeste>) };
  } catch (e) { avisar.silencioso("teste do começo: ler", e); }
  return INICIAL;
}
export function guardarEstado(e: EstadoTeste): void {
  try { localStorage.setItem(CHAVE, JSON.stringify(e)); } catch (erro) { avisar.silencioso("teste do começo: guardar", erro); }
}

/** The test screens exist only in preview links and on the developer's machine, never on the real site. */
export const ehLinkDeTeste = (host: string) => host.endsWith(".vercel.app") || host === "localhost" || host === "127.0.0.1";
