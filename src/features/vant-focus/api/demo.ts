/* VANT Focus DEMONSTRATION (Rick, 29/11/2026 19:38): while Apple has not approved Family Controls
   (Distribution), the TestFlight build ships every Focus screen and flow WITHOUT the native blocker.
   This stands in for the native plugin with the same methods and rules, simulated on the phone:
   NO app is really blocked. Only for Rick's and the homologation account; everyone else sees nothing.
   The native implementation (PR #416) replaces it with no screen change. */
import type { AppAndroid, Autorizacao, EstadoFoco, EventoFoco } from "./ponte";

export const CONTAS_DEMO = new Set(["79312077-3496-44b0-b543-4c9f81425425", "6261573e-d339-466d-b7de-665d2b6c76f4"]);
const APPS: { pacote: string; nome: string }[] = [
  { pacote: "instagram", nome: "Instagram" }, { pacote: "tiktok", nome: "TikTok" }, { pacote: "whatsapp", nome: "WhatsApp" },
  { pacote: "youtube", nome: "YouTube" }, { pacote: "facebook", nome: "Facebook" }, { pacote: "kwai", nome: "Kwai" },
  { pacote: "x", nome: "X (Twitter)" }, { pacote: "jogos", nome: "Jogos" },
];
const MAX_MS = 16 * 60 * 60 * 1000;

interface Demo { autorizacao: Autorizacao; pacotes: string[]; ativo: boolean; ativoDesde: number; liberadoAte: number; eventos: EventoFoco[] }
const NOVO: Demo = { autorizacao: "pendente", pacotes: [], ativo: false, ativoDesde: 0, liberadoAte: 0, eventos: [] };

export function criarDemo(conta: string, agora: () => number = Date.now) {
  const chave = `orbis_focus_demo:${conta}`;
  const ler = (): Demo => { try { return { ...NOVO, ...(JSON.parse(localStorage.getItem(chave) ?? "null") ?? {}) }; } catch { return { ...NOVO }; } };
  const gravar = (d: Demo) => { try { localStorage.setItem(chave, JSON.stringify(d)); } catch { /* only for this visit */ } };
  const registrar = (d: Demo, e: string) => { d.eventos = [...d.eventos, { e, t: agora() }].slice(-50); };
  /** the same rule as the native side: an access that ended re-blocks; a session never passes 16 h */
  const reavaliar = (d: Demo) => {
    if (d.liberadoAte && d.liberadoAte <= agora()) { d.liberadoAte = 0; registrar(d, "rebloqueio"); }
    if (d.ativo && agora() - d.ativoDesde > MAX_MS) { d.ativo = false; d.liberadoAte = 0; registrar(d, "expirou"); }
    gravar(d); return d;
  };
  const retrato = (d: Demo): EstadoFoco => ({
    disponivel: true, demo: true, autorizacao: d.autorizacao, apps: d.pacotes.length, categorias: 0, sites: 0, ativo: d.ativo,
    ...(d.liberadoAte ? { liberadoAte: d.liberadoAte } : {}), pedidoUmApp: false, liberadoUmApp: false,
  });
  const com = async (f: (d: Demo) => void) => { const d = reavaliar(ler()); f(d); gravar(d); return retrato(d); };

  return {
    estado: () => com(() => {}),
    autorizar: () => com((d) => { d.autorizacao = "aprovado"; }),
    escolherApps: async (): Promise<EstadoFoco> => { throw new Error("use_listarApps"); },
    listarApps: async (): Promise<{ apps: AppAndroid[] }> => {
      const d = ler(); return { apps: APPS.map((a) => ({ ...a, sistema: false, escolhido: d.pacotes.includes(a.pacote) })) };
    },
    definirApps: (o: { pacotes: string[] }) => com((d) => { d.pacotes = o.pacotes.filter((p) => APPS.some((a) => a.pacote === p)); }),
    iniciar: () => com((d) => { d.ativo = true; d.ativoDesde = agora(); d.liberadoAte = 0; registrar(d, "inicio"); }),
    liberar: async (o: { minutos: number; soApp: boolean }) => {
      const d = reavaliar(ler());
      if (o.minutos < 1 || o.minutos > 60) throw new Error("minutos_invalidos");
      if (!d.ativo) throw new Error("sem_sessao");
      d.liberadoAte = agora() + o.minutos * 60_000; registrar(d, `liberou_${o.minutos}`); gravar(d); return retrato(d);
    },
    rebloquear: () => com((d) => { d.liberadoAte = 0; }),
    encerrar: (o: { motivo: "fim" | "emergencia" }) => com((d) => { d.ativo = false; d.liberadoAte = 0; registrar(d, o.motivo === "emergencia" ? "saida_emergencia" : "fim"); }),
    // the native setup and the one-app picker exist only with the real blocker: the demo keeps the web screens
    abrirAjustes: async () => {},
    configurar: async (): Promise<EstadoFoco & { ligado?: boolean }> => { throw new Error("so_nativo"); },
    escolherUm: async (): Promise<EstadoFoco & { escolhido?: boolean }> => { throw new Error("so_nativo"); },
    eventos: async (o: { limpar: boolean }) => { const d = ler(); const ev = d.eventos; if (o.limpar) { d.eventos = []; gravar(d); } return { eventos: ev }; },
  };
}
