/* VANT Focus on the DEFCON start screen: one row (same shape as the GPS row) that says what will be
   blocked and opens the setup. 2.0 (Rick, 01/12): on the iPhone, a never-asked permission shows the
   onboarding first; the setup itself is native (Apple draws the chosen apps' icons and names only there).
   Android (and the demonstration) keep the web sheet. Nothing on the web / PWA or below iOS 16. */
import { Lock, LockOpen } from "lucide-react";
import { definirContaFoco } from "../api/ponte";
import { useConfigurarFoco } from "../hooks/use-configurar-foco";
import { precisaApresentacao, pronto, quantosApps } from "../lib/regras";
import { focoLigado } from "../lib/sessao";
import { FocoConfigurar } from "./foco-configurar";
import { FocoOnboarding } from "./foco-onboarding";

export function FocoLinhaInicio({ conta }: { conta: string }) {
  definirContaFoco(conta);
  const { e, nativo, ocupado, abrir, ativar, webAberta, fecharWeb, apresentar, fecharApresentacao } = useConfigurarFoco(conta);
  if (!e?.disponivel) return null;
  const ok = pronto(e) && focoLigado(conta);

  return (
    <>
      <button type="button" onClick={() => abrir()} disabled={ocupado}
        className={`flex items-center justify-between gap-3 px-4 h-12 rounded-xl border transition-colors ${ok ? "bg-primary/10 border-primary/30" : "bg-card/50 border-border"}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          {ok ? <Lock className="w-4 h-4 text-primary shrink-0" /> : <LockOpen className="w-4 h-4 text-muted-foreground shrink-0" />}
          <div className="text-left min-w-0">
            <p className="text-xs font-semibold text-foreground leading-tight">VANT Focus{e.demo ? " · demonstração" : ""}</p>
            <p className="text-xs text-muted-foreground leading-tight truncate">
              {ok ? `Bloqueia ${quantosApps(e)} no DEFCON`
                : e.autorizacao === "revogado" ? "Permissão retirada · toque para ativar"
                : pronto(e) ? "Desligado · toque para ligar" : "Escolha os apps que tiram seu foco"}
            </p>
          </div>
        </div>
        <span className="text-xs font-bold text-primary shrink-0">{ok ? "Ajustar" : precisaApresentacao(e) && nativo ? "Ativar" : "Configurar"}</span>
      </button>
      {!nativo && <FocoConfigurar aberta={webAberta} onFechar={fecharWeb} conta={conta} />}
      <FocoOnboarding aberta={apresentar} onFechar={fecharApresentacao} onAtivar={ativar} ocupado={ocupado} />
    </>
  );
}
