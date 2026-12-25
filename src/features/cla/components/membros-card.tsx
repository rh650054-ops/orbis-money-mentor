/* The clan today: who is out selling. Amounts of other members never appear, only the caller's own. */
import { Crown } from "lucide-react";
import { X1Avatar } from "@/components/x1/X1Avatar";
import { useCutucar } from "../api/use-cla-mutations";
import { situacao } from "../lib/semana";
import type { Painel } from "../types";
import { Cartao, CORAL, OK, OURO, reais, Rotulo } from "./pecas";

export function MembrosCard({ painel }: { painel: Painel }) {
  const cutucar = useCutucar();
  const saiu = (m: Painel["membros"][number]) => m.na_rua || m.vendeu.includes(painel.hoje);
  const rua = painel.membros.filter((m) => m.na_rua).length;
  return (
    <Cartao style={{ paddingBottom: 6 }}>
      <Rotulo cor={rua ? OK : undefined}>{rua ? `${rua} na rua agora` : "Ninguém na rua agora"}</Rotulo>
      <ul className="mt-1.5">
        {[...painel.membros].sort((a, b) => Number(saiu(b)) - Number(saiu(a))).map((m) => (
          <li key={m.user_id} className="flex items-center gap-2.5 py-2.5 border-t" style={{ borderColor: "#22201a" }}>
            <X1Avatar url={m.avatar} nome={m.nome} size={42} cor={!saiu(m) ? "#6b665c" : m.eu ? OURO : OK} />
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-extrabold flex items-center gap-1.5 min-w-0"><span className="truncate">{m.eu ? "Você" : m.nome}</span>{m.capitao && <Crown className="w-3.5 h-3.5 shrink-0" style={{ color: OURO }} fill={OURO} aria-label="Capitão" />}</p>
              <p className="text-[12px]" style={{ color: "#8f887c" }}>{situacao(m)}</p>
            </div>
            {m.eu ? <b className="text-[16px] font-black tabular-nums" style={{ color: OURO }}>{reais(painel.meu_hoje)}</b>
              : !saiu(m) && (m.avisado
                ? <span className="text-[12px] font-extrabold" style={{ color: OK }}>Avisado</span>
                : <button type="button" disabled={cutucar.isPending} onClick={() => cutucar.mutate(m.user_id)} aria-label={`Chamar ${m.nome}`} className="h-10 px-3.5 rounded-full border text-[12px] font-extrabold disabled:opacity-50" style={{ color: CORAL, borderColor: "rgba(242,70,90,.4)", background: "#2a0c11" }}>CHAMAR</button>)}
          </li>
        ))}
      </ul>
    </Cartao>
  );
}
