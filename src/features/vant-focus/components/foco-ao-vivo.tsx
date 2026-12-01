/* VANT Focus during the DEFCON: a small pill under the mission ("apps bloqueados · Liberar", or
   "liberado até 14:35 · Bloquear agora"). It opens the access request by itself when the seller came
   from the shield's "Pedir acesso no VANT". Nothing when the blocker is not on. */
import { useEffect, useRef, useState } from "react";
import { Lock, LockOpen } from "lucide-react";
import { useAcaoFoco, useEstadoFoco } from "../api/use-foco";
import { liberadoAte } from "../lib/regras";
import { lerSessao } from "../lib/sessao";
import { FocoLiberar } from "./foco-liberar";

const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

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
  if (!e?.disponivel) return null;
  if (!e.ativo) {
    return lerSessao(sessao).emergencia
      ? <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><LockOpen className="w-3.5 h-3.5" />Bloqueio desligado neste DEFCON</span>
      : null;
  }
  const ate = liberadoAte(e);
  return (
    <>
      {ate ? (
        <button type="button" onClick={() => acao.mutate({ tipo: "rebloquear" })}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-success/40 bg-success/10 text-xs font-bold text-success active:scale-[.97]">
          <LockOpen className="w-3.5 h-3.5" />{e.liberadoUmApp ? "1 app liberado" : "Liberado"} até {hora(ate)} · Bloquear agora
        </button>
      ) : (
        <button type="button" onClick={() => setAberta(true)}
          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-primary/40 bg-primary/10 text-xs font-bold text-primary active:scale-[.97]">
          <Lock className="w-3.5 h-3.5" />{e.demo ? "Focus (demo) · Liberar" : "Apps bloqueados · Liberar"}
        </button>
      )}
      <FocoLiberar aberta={aberta} onFechar={() => setAberta(false)} sessao={sessao} />
    </>
  );
}
