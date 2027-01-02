/* Morning: the last working day was not counted. The total is right; only the flavour waits. */
import { useState } from "react";
import { ChevronRight, Package } from "lucide-react";
import { Gaveta } from "@/shared/components/gaveta";
import { getBrazilDateDaysAgo } from "@/shared/lib/date-utils";
import { useContagemDoDia, useContagensRecentes } from "../api/use-contagem";
import { ContarCaixa } from "./contar-caixa";

const quando = (d: string) => d === getBrazilDateDaysAgo(1) ? "de ontem" : `de ${new Date(`${d}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", timeZone: "UTC" })}`;

export function ContagemPendente({ userId, onContou }: { userId: string; onContou: () => void }) {
  const [aberta, setAberta] = useState(false);
  const dia = useContagensRecentes(userId).data?.pendente ?? null;
  const c = useContagemDoDia(userId, dia ?? "", aberta).data;
  if (!dia) return null;
  return (
    <>
      <button type="button" onClick={() => setAberta(true)} className="w-full mt-4 rounded-[18px] px-4 py-3.5 flex items-center gap-3 text-left active:scale-[.99]" style={{ border: "1px solid rgba(245,184,0,.4)", background: "rgba(245,184,0,.08)" }}>
        <Package className="w-5 h-5 shrink-0" style={{ color: "#F5B800" }} />
        <span className="flex-1 min-w-0"><b className="block text-[14.5px] font-extrabold">Falta contar a caixa {quando(dia)}</b><small className="block text-[12.5px]" style={{ color: "#c9c3b6" }}>O total está certo. O sabor ainda não.</small></span>
        <ChevronRight className="w-5 h-5 shrink-0" style={{ color: "#F5B800" }} />
      </button>
      <Gaveta open={aberta} onOpenChange={setAberta} titulo={`Caixa ${quando(dia)}`}>
        <div className="px-5 pt-3 pb-8">{c && <ContarCaixa userId={userId} c={c} onSalvo={() => { setAberta(false); onContou(); }} />}</div>
      </Gaveta>
    </>
  );
}
