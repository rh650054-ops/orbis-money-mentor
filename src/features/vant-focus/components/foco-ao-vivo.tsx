/* VANT Focus during the DEFCON, 2.0 (Rick, 01/12): one compact seal under the mission. The timer, the
   goal and the sale button stay the stars of the screen. States: Focus on (lock, N apps, manage),
   temporary access (until HH:MM, block now), switched off in this DEFCON, permission taken away (fix in
   Settings). It opens the access request by itself when the seller came from the shield.
   10/12 (Rick, homologation of build 48): the seal never disappears. Focus off → "Ativar Focus" (also
   with a block running: the timer, the goal and the sales are untouched; the DEFCON mirror starts the
   blocking); after the emergency exit → "Reativar"; and "Gerenciar apps" is always there, also with
   the Focus on (add / remove apps; Cancelar keeps the previous list; never an empty list). */
import { useEffect, useRef, useState } from "react";
import { ChevronRight, Lock, LockOpen, ShieldAlert, SlidersHorizontal } from "lucide-react";
import { haptic } from "@/components/financas/planejar/ui";
import { useAcaoFoco, useEstadoFoco } from "../api/use-foco";
import { vantFocus } from "../api/ponte";
import { liberadoAte, quantosApps, seloFoco } from "../lib/regras";
import { focoLigado, gravarSessao, lerSessao } from "../lib/sessao";
import { useConfigurarFoco } from "../hooks/use-configurar-foco";
import { FocoConfigurar } from "./foco-configurar";
import { FocoOnboarding } from "./foco-onboarding";
import { FocoEmblema } from "./foco-emblema";
import { FocoLiberar } from "./foco-liberar";
import { OURO } from "./foco-tela";

const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const SELO = "inline-flex items-center gap-2 h-9 pl-3 pr-2.5 rounded-full text-[12.5px] font-bold active:scale-[.97] transition-transform";

export function FocoAoVivo({ sessao }: { sessao: string | null }) {
  const e = useEstadoFoco().data;
  const acao = useAcaoFoco();
  const [aberta, setAberta] = useState(false);
  const visto = useRef<number | null>(null);
  useEffect(() => {  // came from the shield: open the request once per tap on "Pedir acesso"
    if (e?.ativo && e.pedidoAcesso && visto.current !== e.pedidoAcesso && Date.now() - e.pedidoAcesso < 15 * 60_000) {
      visto.current = e.pedidoAcesso; setAberta(true);
    }
  }, [e?.ativo, e?.pedidoAcesso]);
  const conta = sessao ? sessao.split(":")[0] ?? null : null;
  const cfg = useConfigurarFoco(conta);
  const selo = seloFoco(e, { ligado: focoLigado(conta), emergencia: lerSessao(sessao).emergencia });
  if (!selo || !e) return null;
  const setup = (
    <>
      {!cfg.nativo && conta && <FocoConfigurar aberta={cfg.webAberta} onFechar={cfg.fecharWeb} conta={conta} />}
      <FocoOnboarding aberta={cfg.apresentar} onFechar={cfg.fecharApresentacao} onAtivar={cfg.ativar} ocupado={cfg.ocupado} />
    </>
  );
  const gerenciar = (
    <button type="button" disabled={cfg.ocupado} onClick={() => { haptic(); cfg.abrir(); }} aria-label="Gerenciar aplicativos"
      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-[12.5px] font-bold text-muted-foreground border border-border active:scale-[.97] disabled:opacity-60">
      <SlidersHorizontal className="w-3.5 h-3.5" />Gerenciar apps
    </button>
  );

  if (selo === "inativo" || selo === "desligado") {
    const reativar = selo === "desligado";
    return (
      <>
        <button type="button" disabled={cfg.ocupado} onClick={() => {
          haptic();
          // undoing the emergency exit of THIS DEFCON: the request count and waits stay as they were
          if (reativar) gravarSessao(sessao, { ...lerSessao(sessao), emergencia: false });
          cfg.abrir(true);
        }} className={`${SELO} disabled:opacity-60`}
          style={{ background: "rgba(245,184,0,.08)", border: "1px solid rgba(245,184,0,.32)", color: OURO }}>
          <Lock className="w-4 h-4" />{reativar ? "Focus desligado neste DEFCON" : "Ativar Focus"}
          <span className="opacity-70">· {reativar ? "Reativar" : "Ligar"}</span>
        </button>
        {setup}
      </>
    );
  }
  if (selo === "aguardando") {
    return (
      <span className="inline-flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Lock className="w-3.5 h-3.5" />Focus volta no próximo bloco</span>
        {gerenciar}{setup}
      </span>
    );
  }

  if (selo === "revogado") {
    return (
      <button type="button" onClick={() => { haptic(); void vantFocus.abrirAjustes(); }} className={SELO}
        style={{ background: "rgba(242,107,92,.1)", border: "1px solid rgba(242,107,92,.35)", color: "#F26B5C" }}>
        <ShieldAlert className="w-4 h-4" />Permissão do Tempo de Uso retirada<span className="opacity-70">· Ativar</span>
      </button>
    );
  }
  const ate = liberadoAte(e);
  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-2">
      {selo === "temporario" && ate ? (
        <button type="button" onClick={() => { haptic(); acao.mutate({ tipo: "rebloquear" }); }} className={SELO}
          style={{ background: "rgba(52,199,115,.1)", border: "1px solid rgba(52,199,115,.35)", color: "#34C773" }}>
          <LockOpen className="w-4 h-4" />{e.liberadoUmApp ? "1 app liberado" : "Liberado"} até {hora(ate)}<span className="opacity-70">· Bloquear</span>
        </button>
      ) : (
        <button type="button" onClick={() => { haptic(); setAberta(true); }} className={SELO}
          style={{ background: "rgba(245,184,0,.08)", border: "1px solid rgba(245,184,0,.32)", color: OURO }}>
          <span className="-ml-1.5 -my-1"><FocoEmblema tamanho={26} /></span>
          <span className="text-foreground">Focus ativo</span>
          {quantosApps(e) && <span className="text-muted-foreground font-semibold">· {quantosApps(e)}</span>}
          <ChevronRight className="w-4 h-4 opacity-70" />
        </button>
      )}
      {gerenciar}
      <FocoLiberar aberta={aberta} onFechar={() => setAberta(false)} sessao={sessao} />
      {setup}
    </span>
  );
}
