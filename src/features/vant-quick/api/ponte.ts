import { Capacitor, registerPlugin } from "@capacitor/core";
import { plataforma } from "@/shared/lib/platform";
import { ConfiancaSchema, type Atividade, type Confianca, type Mes, type Painel } from "../types";

/* The native side of VANT Quick (ios/App/App/VantQuickPlugin.swift): App Group storage, widget
   reloads and the DEFCON Live Activity. iPhone only; everywhere else every call is a no-op.
   Never throws: a widget problem must never break a sale in the app. */
interface PluginQuick {
  definirConta(o: { conta: string | null }): Promise<void>;
  salvarConfig(o: { valor: number; rotulo: string } | { valor: null; rotulo: null }): Promise<void>;
  salvarPainel(o: { painel: Painel }): Promise<void>;
  salvarMes(o: { mes: Mes }): Promise<void>;
  guardarCredencial(o: { token: string; servidor: string }): Promise<void>;
  definirInterativo(o: { ativo: boolean }): Promise<void>;
  atividade(o: { acao: "atualizar"; dados: Atividade } | { acao: "encerrar"; dados?: Atividade }): Promise<void>;
  /** "Sons" and "Vibração" of Configurações, for the lock screen sale sound and the block-end notification */
  preferencias(o: { som: boolean; vibracao: boolean }): Promise<void>;
  /** the iPhone's haptic engine (the web view has no navigator.vibrate) */
  vibrar(o: { tipo: "venda" | "bloco" }): Promise<void>;
  /** Pix da confiança (test build, 25/12): contacts typed on the widget's keypad, on this iPhone only */
  confianca(): Promise<unknown>;
  /** digits that were being typed on the widget when the app opened (moved to the app, counted once) */
  retomarContato(): Promise<{ numero?: string }>;
  anotarContato(o: { numero: string }): Promise<void>;
  zerarContatos(): Promise<void>;
  limpar(): Promise<void>;
  estado(): Promise<EstadoQuick>;
  filaOffline(o: { sincronizar: boolean }): Promise<FilaOffline>;
}

/** 05/12 (build 46): quick sales kept on the phone without a connection (this account only). */
export interface FilaOffline {
  guardadas: number;
  revisao: number;
  valorGuardado: number;
  /** kept sales of another account (sent only when that account signs in again) */
  outraConta: number;
}

/** Diagnosis of the widget channel (Minha Conta). */
export interface EstadoQuick {
  /** the App Group container exists in the app */
  grupo: boolean;
  temConta: boolean;
  painelData?: string;
  painelEm?: number;
  /** when the widget last built its timeline, and whether it saw this account */
  widgetLeuEm?: number;
  widgetViuConta?: boolean;
  widgetPainelData?: string;
}

const nativo = registerPlugin<PluginQuick>("VantQuick");
export const temQuick = () => plataforma() === "ios";
/** the native side is really there (false = the plugin was not registered in this build) */
export const pluginCarregado = () => temQuick() && Capacitor.isPluginAvailable("VantQuick");

async function seguro<T>(f: () => Promise<T>, padrao: T): Promise<T> {
  if (!temQuick()) return padrao;
  try { return await f(); } catch (e) { console.warn("[vant-quick]", e instanceof Error ? e.message : e); return padrao; }
}

export const quick = {
  definirConta: (conta: string | null) => seguro(() => nativo.definirConta({ conta }), undefined),
  salvarConfig: (valor: number | null, rotulo: string | null) =>
    seguro(() => nativo.salvarConfig(valor === null || rotulo === null ? { valor: null, rotulo: null } : { valor, rotulo }), undefined),
  salvarPainel: (painel: Painel) => seguro(() => nativo.salvarPainel({ painel }), undefined),
  /** month goal widget (an older build without the method just ignores it) */
  salvarMes: (mes: Mes) => seguro(() => nativo.salvarMes({ mes }), undefined),
  /** the device credential goes straight to the Keychain (never kept on the web side) */
  guardarCredencial: (token: string, servidor: string) => seguro(async () => { await nativo.guardarCredencial({ token, servidor }); return true; }, false),
  definirInterativo: (ativo: boolean) => seguro(() => nativo.definirInterativo({ ativo }), undefined),
  atualizarAtividade: (dados: Atividade) => seguro(() => nativo.atividade({ acao: "atualizar", dados }), undefined),
  /** `final` (an ended DEFCON): the day's result stays on the lock screen for a few minutes */
  encerrarAtividade: (final?: Atividade | null) => seguro(() => nativo.atividade(final ? { acao: "encerrar", dados: final } : { acao: "encerrar" }), undefined),
  preferencias: (som: boolean, vibracao: boolean) => seguro(() => nativo.preferencias({ som, vibracao }), undefined),
  vibrar: (tipo: "venda" | "bloco") => seguro(() => nativo.vibrar({ tipo }), undefined),
  confianca: () => seguro<Confianca | null>(async () => ConfiancaSchema.parse(await nativo.confianca()), null),
  retomarContato: () => seguro<string | null>(async () => (await nativo.retomarContato()).numero ?? null, null),
  anotarContato: (numero: string) => seguro(async () => { await nativo.anotarContato({ numero }); return true; }, false),
  zerarContatos: () => seguro(() => nativo.zerarContatos(), undefined),
  limpar: () => seguro(() => nativo.limpar(), undefined),
  estado: () => seguro<EstadoQuick | null>(() => nativo.estado(), null),
  /** sends the kept sales first when asked, then says what is still kept (an older build: null) */
  filaOffline: (sincronizar: boolean) => seguro<FilaOffline | null>(() => nativo.filaOffline({ sincronizar }), null),
};
