/* After saving the cost from receipts: "Achei no seu extrato. É essa?" for each part paid by
   card/Pix. Same look as MercadoBanco. Nothing in the bank changes until the vendor says yes. */
import { useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { useConfirmarNotaBanco } from "../api/use-notas-banco";
import type { CandidatoBanco, NotaAConferir } from "../api/notas-conferir";
import { reais } from "./campos";

const CAIXA = { background: "#121211", border: "1px solid #26241f" };
const nome = (c: CandidatoBanco) => (c.comerciante || c.descricao || "Compra no débito").slice(0, 40);
const quando = (c: CandidatoBanco) => {
  const [, m, d] = c.data.split("-");
  return `${d}/${m}${c.hora ? ` às ${c.hora.slice(0, 5).replace(":", "h")}` : ""}`;
};

function UmaNota({ nota }: { nota: NotaAConferir }) {
  const confirmar = useConfirmarNotaBanco();
  const [escolhida, setEscolhida] = useState<CandidatoBanco | null>(null);
  const [nenhuma, setNenhuma] = useState(false);
  if (escolhida) {
    return (
      <p className="text-[13px] font-bold flex items-center gap-1.5" style={{ color: "#4ADE80" }}>
        <ShieldCheck className="w-4 h-4 shrink-0" /> {nota.loja}: {nome(escolhida)} marcada como Mercadoria
      </p>
    );
  }
  if (nenhuma) return <p className="text-[13px] font-bold" style={{ color: "#b9b3a6" }}>{nota.loja}: nada mudou no seu extrato.</p>;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[13px] font-bold" style={{ color: "#b9b3a6" }}>
        {nota.loja} · {reais(nota.valor)}: achei {nota.candidatos.length === 1 ? "essa saída" : "essas saídas"} no seu extrato. É essa?
      </p>
      {nota.candidatos.map((c) => (
        <div key={c.id} className="flex items-center gap-3 rounded-[14px] px-3 py-2.5" style={CAIXA}>
          <div className="flex-1 min-w-0 flex flex-col">
            <span className="text-[14px] font-black truncate">{nome(c)}</span>
            <span className="text-[12px] font-bold" style={{ color: "#7b766e" }}>{quando(c)}{c.banco ? ` · ${c.banco}` : ""} · {reais(c.valor)}</span>
          </div>
          <button type="button" disabled={confirmar.isPending}
            onClick={() => confirmar.mutate(c.id, { onSuccess: () => setEscolhida(c) })}
            className="h-9 px-3 rounded-[10px] text-[12.5px] font-black shrink-0 flex items-center gap-1.5" style={{ background: "#F5B800", color: "#1A1200" }}>
            {confirmar.isPending && confirmar.variables === c.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null} É essa
          </button>
        </div>
      ))}
      <button type="button" onClick={() => setNenhuma(true)} className="self-start text-[12.5px] font-extrabold underline" style={{ color: "#b9b3a6" }}>
        Não é nenhuma
      </button>
      {confirmar.isError && <p className="text-[12px] font-bold" style={{ color: "#ff7a6b" }}>Não consegui marcar agora. Tenta de novo.</p>}
    </div>
  );
}

export function NotasBancoConferir({ notas }: { notas: NotaAConferir[] }) {
  if (notas.length === 0) return null;
  return (
    <div className="rounded-xl p-3 mt-1 flex flex-col gap-3" style={{ background: "#0e0e10", border: "1px solid #26241f" }}>
      {notas.map((n, i) => <UmaNota key={`${n.loja}-${n.valor}-${i}`} nota={n} />)}
    </div>
  );
}
