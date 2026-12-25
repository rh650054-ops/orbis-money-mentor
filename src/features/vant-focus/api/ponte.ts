import { Capacitor, registerPlugin } from "@capacitor/core";
import { CONTAS_DEMO, criarDemo } from "./demo";

/* VANT Focus, native side (base of 29/11/2026): iOS ios/App/App/VantFocusPlugin.swift (Screen Time:
   FamilyControls / ManagedSettings / DeviceActivity) and Android android/.../VantFocusPlugin.java
   (usage access + a block screen). Primitives only. WHEN they are called (DEFCON start/end,
   progressive unlock 5 s / 1 min / 5 min, 5-30 min access, emergency exit) is decided by the app
   after Rick's specification. Nothing calls this yet. Never throws: the DEFCON must never break
   because the blocker failed. */
/** 01/12: "revogado" = given once, then taken away in the iPhone Settings (iOS says "denied" for both). */
export type Autorizacao = "aprovado" | "negado" | "revogado" | "pendente";

export interface EstadoFoco {
  disponivel: boolean;
  /** demonstration: the screens and flows work, NO app is really blocked (no native blocker in this build) */
  demo?: boolean;
  autorizacao?: Autorizacao;
  /** how many apps / categories / sites are chosen (iOS: opaque Apple tokens) */
  apps?: number;
  categorias?: number;
  sites?: number;
  /** a focus session is on (the chosen apps are blocked unless a temporary access runs) */
  ativo?: boolean;
  /** end of the temporary access, ms since epoch */
  liberadoAte?: number;
  /** the seller tapped "ask for access" on the block screen, ms since epoch */
  pedidoAcesso?: number;
  /** the pending request came from ONE app's block screen: the access can free only that app */
  pedidoUmApp?: boolean;
  /** the running access frees only one app */
  liberadoUmApp?: boolean;
  /** Android: the two system settings the blocker needs */
  usoLiberado?: boolean;
  sobreposicaoLiberada?: boolean;
}

export interface EventoFoco { e: string; t: number }

interface PluginFoco {
  estado(): Promise<EstadoFoco>;
  autorizar(): Promise<EstadoFoco>;
  escolherApps(): Promise<EstadoFoco>;
  iniciar(): Promise<EstadoFoco>;
  liberar(o: { minutos: number; soApp: boolean }): Promise<EstadoFoco>;
  rebloquear(): Promise<EstadoFoco>;
  encerrar(o: { motivo: "fim" | "emergencia" }): Promise<EstadoFoco>;
  eventos(o: { limpar: boolean }): Promise<{ eventos: EventoFoco[] }>;
  /** Android only: no system picker there, the app lists the apps and saves the chosen packages */
  listarApps(): Promise<{ apps: AppAndroid[] }>;
  definirApps(o: { pacotes: string[] }): Promise<EstadoFoco>;
  /** 01/12, iPhone: the iPhone Settings page of the VANT */
  abrirAjustes(): Promise<void>;
  /** 01/12, iPhone: the native setup (chosen apps with Apple's icons and names); the DEFCON switch goes in and back */
  configurar(o: { ligado: boolean }): Promise<EstadoFoco & { ligado?: boolean }>;
  /** 01/12, iPhone: pick ONE blocked app for the next access (then liberar with soApp frees only it) */
  escolherUm(): Promise<EstadoFoco & { escolhido?: boolean }>;
}

export interface AppAndroid { pacote: string; nome: string; sistema: boolean; escolhido: boolean }

const INDISPONIVEL: EstadoFoco = { disponivel: false };
let plugin: PluginFoco | null | undefined;
let conta: string | null = null;
let demo: { conta: string; p: PluginFoco } | null = null;

/** The signed-in account. Only Rick's and the homologation account see VANT Focus (01/12, real-blocker
    homologation): every other account gets nothing, even in a build that carries the native blocker. */
export function definirContaFoco(c: string | null) { conta = c; }

/** 01/12 (Rick): the real blocker no longer depends on the demonstration. With the native plugin in the
    build, the authorized accounts use it. Without it (a build made without the blocker) the demonstration
    stands in only when VITE_FOCUS_DEMO=1 was set for that build; otherwise Focus does not show, so a
    missing native blocker is never mistaken for a working one. */
const demoLigada = () => import.meta.env.VITE_FOCUS_DEMO === "1";

const nativo = (): PluginFoco | null => {
  const p = Capacitor.getPlatform();
  if (p !== "ios" && p !== "android") return null;
  if (!conta || !CONTAS_DEMO.has(conta)) return null;          // restricted to the two accounts
  if (plugin === undefined) {
    plugin = Capacitor.isPluginAvailable("VantFocus") ? registerPlugin<PluginFoco>("VantFocus") : null;
  }
  if (plugin) return plugin;
  if (!demoLigada()) return null;
  if (demo?.conta !== conta) demo = { conta, p: criarDemo(conta) };
  return demo.p;
};

async function seguro<T>(f: (p: PluginFoco) => Promise<T>, padrao: T): Promise<T> {
  const p = nativo();
  if (!p) return padrao;
  try { return await f(p); } catch { return padrao; }
}

export const vantFocus = {
  estado: () => seguro((p) => p.estado(), INDISPONIVEL),
  autorizar: () => seguro((p) => p.autorizar(), INDISPONIVEL),
  escolherApps: () => seguro((p) => p.escolherApps(), INDISPONIVEL),
  iniciar: () => seguro((p) => p.iniciar(), INDISPONIVEL),
  /** temporary access; the native side accepts 1-60 minutes and re-blocks by itself */
  /** soApp (default): when the request came from one app's block screen, only that app is freed */
  liberar: (minutos: number, soApp = true) => seguro((p) => p.liberar({ minutos: Math.round(minutos), soApp }), INDISPONIVEL),
  rebloquear: () => seguro((p) => p.rebloquear(), INDISPONIVEL),
  encerrar: (motivo: "fim" | "emergencia" = "fim") => seguro((p) => p.encerrar({ motivo }), INDISPONIVEL),
  eventos: (limpar = false) => seguro((p) => p.eventos({ limpar }).then((r) => r.eventos), [] as EventoFoco[]),
  listarApps: () => seguro((p) => p.listarApps().then((r) => r.apps), [] as AppAndroid[]),
  definirApps: (pacotes: string[]) => seguro((p) => p.definirApps({ pacotes }), INDISPONIVEL),
  abrirAjustes: () => seguro((p) => p.abrirAjustes().then(() => true), false),
  configurar: (ligado: boolean) => seguro((p) => p.configurar({ ligado }), INDISPONIVEL as EstadoFoco & { ligado?: boolean }),
  escolherUm: () => seguro((p) => p.escolherUm(), INDISPONIVEL as EstadoFoco & { escolhido?: boolean }),
  /** test hook */
  _reiniciar: () => { plugin = undefined; demo = null; conta = null; },
};
