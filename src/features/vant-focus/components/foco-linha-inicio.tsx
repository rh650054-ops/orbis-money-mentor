/* VANT Focus on the DEFCON start screen: one row (same shape as the GPS row) that says what will be
   blocked and opens the setup. Nothing on the web / PWA or on an iPhone below iOS 16. */
import { useState } from "react";
import { Lock, LockOpen } from "lucide-react";
import { definirContaFoco } from "../api/ponte";
import { useEstadoFoco } from "../api/use-foco";
import { pronto, resumoEscolha } from "../lib/regras";
import { focoLigado } from "../lib/sessao";
import { FocoConfigurar } from "./foco-configurar";

export function FocoLinhaInicio({ conta }: { conta: string }) {
  definirContaFoco(conta);
  const e = useEstadoFoco().data;
  const [aberta, setAberta] = useState(false);
  if (!e?.disponivel) return null;
  const ok = pronto(e) && focoLigado(conta);
  return (
    <>
      <button type="button" onClick={() => setAberta(true)}
        className={`flex items-center justify-between gap-3 px-4 h-12 rounded-xl border transition-colors ${ok ? "bg-primary/10 border-primary/30" : "bg-card/50 border-border"}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          {ok ? <Lock className="w-4 h-4 text-primary shrink-0" /> : <LockOpen className="w-4 h-4 text-muted-foreground shrink-0" />}
          <div className="text-left min-w-0">
            <p className="text-xs font-semibold text-foreground leading-tight">VANT Focus{e.demo ? " · demonstração" : ""}</p>
            <p className="text-xs text-muted-foreground leading-tight truncate">
              {ok ? `Bloqueia ${resumoEscolha(e)} no DEFCON` : pronto(e) ? "Desligado · toque para ligar" : "Escolha os apps que tiram seu foco"}
            </p>
          </div>
        </div>
        <span className="text-xs font-bold text-primary shrink-0">{ok ? "Ajustar" : "Configurar"}</span>
      </button>
      <FocoConfigurar aberta={aberta} onFechar={() => setAberta(false)} conta={conta} />
    </>
  );
}
