/* Resumo · Entradas hoje | Saídas hoje: what came in and went out of the bank today, transfers
   between the seller's own accounts left out. Bank money, not revenue nor business costs. */
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { COR, reais } from "../pecas";
import { CurvaOuro } from "./curva-ouro";

const MASCARA = "R$ •••••";

export interface MovimentoProps {
  carregando: boolean;
  erro: boolean;
  entradas: number;
  saidas: number;
  qtd: number;
  oculto: boolean;
  /** some bank has no recent read: today's list may be incomplete */
  parcial: boolean;
}

function Lado({ tipo, valor, oculto }: { tipo: "entrada" | "saida"; valor: number | null; oculto: boolean }) {
  const entrada = tipo === "entrada";
  const cor = entrada ? COR.verde : COR.vermelho;
  const Icone = entrada ? ArrowDownLeft : ArrowUpRight;
  return (
    <div className="flex-1 min-w-0 flex items-center gap-2.5">
      <span aria-hidden className="w-9 h-9 max-[359px]:hidden rounded-full shrink-0 flex items-center justify-center"
        style={{ background: entrada ? "rgba(61,214,140,.12)" : "rgba(255,107,94,.12)" }}>
        <Icone className="w-[18px] h-[18px]" strokeWidth={2.4} style={{ color: cor }} />
      </span>
      <div className="min-w-0">
        <p className="text-[12px] font-semibold whitespace-nowrap" style={{ color: COR.sub }}>{entrada ? "Entradas hoje" : "Saídas hoje"}</p>
        {valor == null
          ? <div aria-busy="true" className="h-5 w-20 rounded mt-1 animate-pulse" style={{ background: "#1f1e1a" }} />
          : <p className="text-[18px] max-[359px]:text-[16px] font-black tabular-nums leading-tight mt-0.5 truncate" style={{ color: COR.texto }}>
              {oculto ? MASCARA : reais(valor)}
            </p>}
      </div>
    </div>
  );
}

export function MovimentoHojeCard(p: MovimentoProps) {
  const vazio = !p.carregando && !p.erro && p.qtd === 0;
  return (
    <section aria-label="Movimento de hoje" className="orbis-card-in relative overflow-hidden rounded-[20px] border px-4 pt-4 pb-3"
      style={{ background: COR.cartao, borderColor: COR.borda }}>
      {p.erro
        ? <p className="text-[13.5px] font-semibold py-2" style={{ color: COR.mute }}>Movimento de hoje indisponível agora.</p>
        : (
          <div className="flex items-stretch gap-3">
            <Lado tipo="entrada" valor={p.carregando ? null : p.entradas} oculto={p.oculto} />
            <span aria-hidden className="w-px self-stretch" style={{ background: COR.linha }} />
            <Lado tipo="saida" valor={p.carregando ? null : p.saidas} oculto={p.oculto} />
          </div>
        )}
      {!p.erro && !p.carregando && (
        <p className="relative z-10 text-[11.5px] mt-2.5 text-center" style={{ color: COR.mute }}>
          {vazio ? "Nenhuma movimentação no banco hoje" : <>No banco<span className="max-[359px]:hidden"> · sem transferências entre suas contas</span></>}
          {p.parcial && " · pode faltar banco sem leitura recente"}
        </p>
      )}
      <CurvaOuro id="curva-movimento" altura={22} className="absolute left-0 right-0 bottom-0 opacity-70" />
    </section>
  );
}
