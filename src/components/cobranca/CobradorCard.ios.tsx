/* End of the day on the iPhone: how much is still missing and who took something today. Only information the
 * seller typed. The Pix charge of ./CobradorCard (site and Android) is not part of the iPhone app. */
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { carregarClientesDoDia, fmt, horaBR, iniciais, telefoneBonito, telefoneServe, type ClienteDoDia } from "./cobranca-lib";

const OK = "#3DD68C";

export function CobradorCard({ userId, faltouCair, pixAindaPodeCair = false }: {
  userId?: string; faltouCair: number;
  /** bank connected: the difference may be a Pix the bank has not shown yet (read until 23:59) */
  pixAindaPodeCair?: boolean;
}) {
  const [lista, setLista] = useState<ClienteDoDia[] | null>(null);
  useEffect(() => {
    if (!userId) return;
    let vivo = true;
    carregarClientesDoDia().then((c) => { if (vivo) setLista(c); }, () => { if (vivo) setLista([]); });
    return () => { vivo = false; };
  }, [userId]);

  if (!userId || !lista) return null;
  const falta = faltouCair > 0.005;
  if (!falta && lista.length === 0) return null;
  const tom = !falta ? OK : pixAindaPodeCair ? "#F5B800" : "#ff8a97";

  return (
    <div className="rounded-2xl border overflow-hidden" style={{ borderColor: `${tom}47`, background: "linear-gradient(180deg,#121214,#0b0b0d)" }}>
      <div className="px-4 pt-3.5 pb-3 flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-black tracking-[.15em]" style={{ color: tom }}>{!falta ? "TUDO RECEBIDO HOJE" : pixAindaPodeCair ? "AINDA NÃO CAIU" : "FALTOU CAIR HOJE"}</p>
          <p className="text-[12px] mt-1.5 leading-relaxed" style={{ color: "var(--orbis-fg-2)" }}>
            {!falta ? "Nada em aberto." : pixAindaPodeCair ? "O banco ainda não mostrou esse valor. Pix atrasado entra sozinho até 23:59." : "É a diferença entre o que você lançou e o que recebeu."}
          </p>
        </div>
        {falta && <p className="orbis-num text-[20px] font-black tracking-[-.03em] leading-none shrink-0 pt-0.5" style={{ color: tom }}>{fmt(faltouCair)}</p>}
      </div>
      {lista.length > 0 && (
        <div className="px-4 pb-3">
          <p className="text-[9.5px] font-black tracking-[.18em] pb-1" style={{ color: "var(--orbis-fg-3)" }}>CLIENTES DE HOJE</p>
          {lista.slice(0, 6).map((c) => (
            <div key={c.client_id} className="flex items-center gap-3 py-2.5" style={{ borderTop: "1px solid var(--orbis-line)" }}>
              <span className="w-[38px] h-[38px] rounded-[13px] shrink-0 flex items-center justify-center text-[12.5px] font-black" style={{ background: "#16151a", border: "1px solid #2a2823", color: "#e9e4d8" }}>{iniciais(c.nome)}</span>
              <span className="flex-1 min-w-0">
                <span className="block text-[14px] font-extrabold truncate">{c.nome || "Cliente"}</span>
                <span className="block text-[11.5px] truncate" style={{ color: "var(--orbis-fg-3)" }}>
                  {c.hora ? `levou ${horaBR(c.hora)}` : "hoje"}{telefoneServe(c.telefone) ? ` · ${telefoneBonito(c.telefone)}` : " · sem telefone"}
                </span>
              </span>
              {c.cobranca_status === "paga"
                ? <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-black" style={{ color: OK }}><Check className="w-3.5 h-3.5" strokeWidth={3} /> PAGOU</span>
                : <span className="shrink-0 text-[13px] font-extrabold tabular-nums">{fmt(c.valor)}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
