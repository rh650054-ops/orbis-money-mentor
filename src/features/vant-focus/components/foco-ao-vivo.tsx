/* VANT Focus during the DEFCON, 2.0 (Rick, 01/12): one compact seal under the mission. The timer, the
   goal and the sale button stay the stars of the screen. States: Focus on (lock, N apps, manage),
   temporary access (until HH:MM, block now), switched off in this DEFCON, permission taken away (fix in
   Settings). It opens the access request by itself when the seller came from the shield. */
import { useEffect, useRef, useState } from "react";
import { ChevronRight, LockOpen, ShieldAlert } from "lucide-react";
import { haptic } from "@/components/financas/planejar/ui";
import { useAcaoFoco, useEstadoFoco } from "../api/use-foco";
import { vantFocus } from "../api/ponte";
import { liberadoAte, quantosApps, seloFoco } from "../lib/regras";
import { focoLigado, lerSessao } from "../lib/sessao";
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
  const selo = seloFoco(e, { ligado: focoLigado(conta), emergencia: lerSessao(sessao).emergencia });
  if (!selo || !e) return null;

  if (selo === "revogado") {
    return (
      <button type="button" onClick={() => { haptic(); void vantFocus.abrirAjustes(); }} className={SELO}
        style={{ background: "rgba(242,107,92,.1)", border: "1px solid rgba(242,107,92,.35)", color: "#F26B5C" }}>
        <ShieldAlert className="w-4 h-4" />Permissão do Tempo de Uso retirada<span className="opacity-70">· Ativar</span>
      </button>
    );
  }
  if (selo === "desligado") {
    return <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><LockOpen className="w-3.5 h-3.5" />Focus desligado neste DEFCON</span>;
  }
  const ate = liberadoAte(e);
  return (
    <>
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
      <FocoLiberar aberta={aberta} onFechar={() => setAberta(false)} sessao={sessao} />
    </>
  );
}
