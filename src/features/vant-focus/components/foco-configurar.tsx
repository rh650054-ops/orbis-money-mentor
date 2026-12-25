/* VANT Focus setup (sheet): 1) the system permission, 2) the apps to block, 3) the switch "with the
   DEFCON". Raio-X look. iPhone: Apple's picker (VANT never sees which apps). Android: our own list. */
import { useState } from "react";
import { Check, ChevronRight, Lock } from "lucide-react";
import { Folha } from "@/shared/components/vant-ui";
import { Cartao, COR, haptic } from "@/components/financas/planejar/ui";
import { Capacitor } from "@capacitor/core";
import { vantFocus } from "../api/ponte";
import { useAcaoFoco, useEstadoFoco } from "../api/use-foco";
import { pronto, resumoEscolha } from "../lib/regras";
import { definirFocoLigado, focoLigado } from "../lib/sessao";
import { FocoAppsAndroid } from "./foco-apps-android";
import { AvisoDemo } from "./aviso-demo";

const ROT = "text-[11px] font-black tracking-[.14em] uppercase";

function Passo({ n, feito, titulo, sub, acao, onClick, ocupado }: { n: number; feito: boolean; titulo: string; sub: string; acao: string; onClick: () => void; ocupado?: boolean }) {
  return (
    <button type="button" disabled={ocupado} onClick={() => { haptic(); onClick(); }}
      className="w-full text-left flex items-center gap-3 py-3 -mx-1 px-1 rounded-[12px] active:bg-white/[.05] disabled:opacity-60">
      <span className="w-8 h-8 rounded-full grid place-items-center shrink-0 text-[13px] font-black"
        style={feito ? { background: `${COR.verde}22`, color: COR.verde } : { background: "#1a1916", color: COR.sub }}>
        {feito ? <Check className="w-4 h-4" strokeWidth={3} /> : n}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-semibold" style={{ color: COR.texto }}>{titulo}</span>
        <span className="block text-[12.5px] truncate" style={{ color: COR.mute }}>{sub}</span>
      </span>
      <span className="text-[13px] font-extrabold inline-flex items-center shrink-0" style={{ color: COR.ouro }}>{acao}<ChevronRight className="w-4 h-4" /></span>
    </button>
  );
}

export function FocoConfigurar({ aberta, onFechar, conta }: { aberta: boolean; onFechar: () => void; conta: string }) {
  const e = useEstadoFoco().data;
  const acao = useAcaoFoco();
  const [ligado, setLigado] = useState(() => focoLigado(conta));
  const [lista, setLista] = useState(false);
  const usaLista = Capacitor.getPlatform() === "android" || e?.demo === true;  // no Apple picker: our own list
  const android = Capacitor.getPlatform() === "android" && !e?.demo;
  const autorizado = e?.autorizacao === "aprovado";
  const escolha = resumoEscolha(e);
  const permissaoSub = autorizado ? "Liberado" : android
    ? `${e?.usoLiberado ? "✓" : "•"} Acesso ao uso  ${e?.sobreposicaoLiberada ? "✓" : "•"} Sobrepor apps`
    : e?.demo ? "Toque para simular a permissão" : e?.autorizacao === "negado" ? "Negado · libere em Ajustes > Tempo de Uso"
    : e?.autorizacao === "revogado" ? "Retirada · libere de novo em Ajustes" : "Tempo de Uso do iPhone";
  // "Ver" used to call autorizar again: with the permission already given iOS shows nothing (Rick, 01/12).
  // Granted → open the system settings (Android: its usage / overlay pages via autorizar). Demo: nothing to see.
  const permissao = () => {
    if (!autorizado) return acao.mutate({ tipo: "autorizar" });
    if (android) return acao.mutate({ tipo: "autorizar" });
    if (!e?.demo) void vantFocus.abrirAjustes();
  };

  return (
    <Folha aberta={aberta} onFechar={onFechar} titulo="VANT Focus" sub="Bloqueia os apps que tiram seu foco enquanto o DEFCON roda.">
      {e?.demo && <AvisoDemo />}
      <Cartao className="py-1">
        <Passo n={1} feito={autorizado} titulo="Permissão" sub={permissaoSub} acao={autorizado ? (e?.demo ? "" : "Ajustes") : "Permitir"}
          ocupado={acao.isPending || (autorizado && e?.demo === true)} onClick={permissao} />
        <div className="border-t" style={{ borderColor: "rgba(255,255,255,.06)" }} />
        <Passo n={2} feito={!!escolha} titulo="Apps para bloquear" sub={escolha || "Nenhum escolhido"} acao={escolha ? "Trocar" : "Escolher"}
          ocupado={acao.isPending || !autorizado} onClick={() => (usaLista ? setLista(true) : acao.mutate({ tipo: "escolherApps" }))} />
      </Cartao>

      {e?.ativo ? (
        // 10/12: with the Focus on, the setup manages the apps only (switching it off here dropped every block silently)
        <p className="text-[13px] -mt-1" style={{ color: COR.sub }}>O Focus está ligado. As mudanças nos apps valem na hora, sem reiniciar o DEFCON. Para parar o bloqueio, use a saída de emergência.</p>
      ) : <Cartao>
        <button type="button" role="switch" aria-checked={ligado} disabled={!e || !pronto(e)}
          onClick={() => { haptic(); const v = !ligado; setLigado(v); definirFocoLigado(conta, v); }}
          className="w-full flex items-center justify-between gap-3 text-left disabled:opacity-50">
          <span className="min-w-0">
            <span className="flex items-center gap-2 text-[15px] font-semibold" style={{ color: COR.texto }}><Lock className="w-4 h-4" style={{ color: COR.ouro }} />Ligar junto com o DEFCON</span>
            <span className="block text-[12.5px] mt-0.5" style={{ color: COR.mute }}>Bloqueia ao começar e libera ao encerrar.</span>
          </span>
          <span className="w-11 h-6 rounded-full relative shrink-0 transition-colors" style={{ background: ligado && e && pronto(e) ? COR.verde : "#2a2a2a" }}>
            <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${ligado && e && pronto(e) ? "translate-x-5" : ""}`} />
          </span>
        </button>
      </Cartao>}

      <p className={ROT} style={{ color: COR.mute }}>Como funciona</p>
      <ul className="text-[13px] space-y-1.5 -mt-2" style={{ color: COR.sub }}>
        <li>Precisa usar um app bloqueado? Peça acesso: a espera cresce a cada pedido (5 s, 1 min, 5 min).</li>
        <li>O acesso dura de 5 a 30 minutos e o bloqueio volta sozinho.</li>
        <li>A saída de emergência desliga o bloqueio até o fim do DEFCON.</li>
      </ul>
      {usaLista && <FocoAppsAndroid aberta={lista} onFechar={() => setLista(false)} />}
    </Folha>
  );
}
