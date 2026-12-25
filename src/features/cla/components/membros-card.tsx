/* The clan today, in the same order as the Foco: who sold most first. Amounts are only of today. */
import { Crown, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { X1Avatar } from "@/components/x1/X1Avatar";
import { useCutucar } from "../api/use-cla-mutations";
import { situacao } from "../lib/semana";
import type { Painel, Vendedor } from "../types";
import { Cartao, CORAL, OK, OURO, reais, Rotulo } from "./pecas";

export function MembrosCard({ painel, aoVivo }: { painel: Painel; aoVivo: Vendedor[] | null | undefined }) {
  const cutucar = useCutucar();
  const navigate = useNavigate();
  const saiu = (m: Painel["membros"][number]) => m.na_rua || m.vendeu.includes(painel.hoje);
  const valor = (m: Painel["membros"][number]) => (m.eu ? painel.meu_hoje : aoVivo?.find((v) => v.user_id === m.user_id)?.total);
  const rua = painel.membros.filter((m) => m.na_rua).length;
  return (
    <Cartao style={{ paddingBottom: 6 }}>
      <div className="flex items-center justify-between -my-2.5">
        <Rotulo cor={rua ? OK : undefined}>{rua ? `${rua} na rua agora` : "Ninguém na rua agora"}</Rotulo>
        {painel.membros.length < 8 && <button type="button" onClick={() => navigate("/cla/chamar")} className="h-11 inline-flex items-center gap-1 text-[13px] font-extrabold" style={{ color: OURO }}><Plus className="w-4 h-4" strokeWidth={2.8} />Chamar</button>}
      </div>
      <ul className="mt-1.5">
        {[...painel.membros].sort((a, b) => (valor(b) ?? 0) - (valor(a) ?? 0) || Number(saiu(b)) - Number(saiu(a))).map((m) => (
          <li key={m.user_id} className="flex items-center gap-2.5 py-2.5 border-t" style={{ borderColor: "#22201a" }}>
            <X1Avatar url={m.avatar} nome={m.nome} size={42} cor={!saiu(m) ? "#6b665c" : m.eu ? OURO : OK} />
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-extrabold flex items-center gap-1.5 min-w-0"><span className="truncate">{m.eu ? "Você" : m.nome}</span>{m.capitao && <Crown className="w-3.5 h-3.5 shrink-0" style={{ color: OURO }} fill={OURO} aria-label="Capitão" />}</p>
              <p className="text-[12px]" style={{ color: "#8f887c" }}>{situacao(m)}</p>
            </div>
            {saiu(m) || m.eu ? valor(m) !== undefined && <b className="text-[16px] font-black tabular-nums" style={{ color: m.eu ? OURO : "#fff" }}>{reais(valor(m) ?? 0)}</b>
              : m.avisado
                ? <span className="text-[12px] font-extrabold" style={{ color: OK }}>Avisado</span>
                : <button type="button" disabled={cutucar.isPending} onClick={() => cutucar.mutate(m.user_id)} aria-label={`Chamar ${m.nome}`} className="h-10 px-3.5 rounded-full border text-[12px] font-extrabold disabled:opacity-50" style={{ color: CORAL, borderColor: "rgba(242,70,90,.4)", background: "#2a0c11" }}>CHAMAR</button>}
          </li>
        ))}
      </ul>
    </Cartao>
  );
}
