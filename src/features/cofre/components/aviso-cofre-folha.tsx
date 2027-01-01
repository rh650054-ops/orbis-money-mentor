/* Opens by itself when the vault has less than what was marked: what changed, in four lines, and the two ways out. */
import { useEffect, useState } from "react";
import { ArrowRight, ChevronLeft, PiggyBank, Receipt } from "lucide-react";
import { BotaoPrimario, BotaoSecundario, COR, Folha, LinhaTocavel } from "@/components/financas/planejar/ui";
import { reais } from "./faixa-cofre";

export interface MudouCofre { saldoAntes: number | null; saldo: number; contas: [number, number]; objetivos: [number, number]; porDia: [number, number]; falta: number }
export interface ContaPraPagar { id: string; nome: string; valor: number }

function Linha({ rotulo, de, para, cor = COR.texto }: { rotulo: string; de: number | null; para: number; cor?: string }) {
  const mudou = de !== null && Math.abs(de - para) > 0.5;
  return (
    <div className="flex items-center justify-between gap-3 min-h-[52px] border-b last:border-b-0" style={{ borderColor: "rgba(255,255,255,.07)" }}>
      <span className="text-[14.5px]" style={{ color: COR.sub }}>{rotulo}</span>
      <span className="flex items-center gap-2 tabular-nums">
        {mudou && <><s className="text-[14px]" style={{ color: COR.mute }}>{reais(de)}</s><ArrowRight className="w-3.5 h-3.5" style={{ color: COR.mute }} aria-label="agora" /></>}
        <b className="text-[17px] font-black" style={{ color: mudou ? cor : COR.texto }}>{reais(para)}</b>
      </span>
    </div>
  );
}

interface Props { open: boolean; titulo: string; leu: string; m: MudouCofre; contas: ContaPraPagar[]; onEntendi: () => void; onPaguei: (id: string) => void }

export function AvisoCofreFolha({ open, titulo, leu, m, contas, onEntendi, onPaguei }: Props) {
  const [pagando, setPagando] = useState(false);
  useEffect(() => { if (open) setPagando(false); }, [open]);
  const saiu = m.saldoAntes !== null ? m.saldoAntes - m.saldo : 0;
  const manchete = saiu > 0.5 ? `Saiu ${reais(saiu)} do seu cofre` : `Faltam ${reais(m.falta)} no seu cofre`;
  return (
    <Folha open={open} onOpenChange={(o) => { if (!o) onEntendi(); }} titulo={pagando ? "Qual conta você pagou?" : manchete} subtitulo={pagando ? "Ela sai do guardado e o plano se ajusta." : `${titulo} · conferido ${leu}`}>
      {pagando ? (
        <>
          <div>{contas.map((c) => (
            <LinhaTocavel key={c.id} onClick={() => onPaguei(c.id)} className="min-h-[52px] flex items-center justify-between gap-3">
              <span className="text-[15px] font-semibold truncate" style={{ color: COR.texto }}>{c.nome}</span>
              <b className="text-[15px] tabular-nums shrink-0" style={{ color: COR.texto }}>{reais(c.valor)}</b>
            </LinhaTocavel>))}</div>
          <BotaoSecundario onClick={() => setPagando(false)}><ChevronLeft className="w-4 h-4" />Voltar</BotaoSecundario>
        </>
      ) : (
        <>
          <div className="rounded-[16px] border px-3.5" style={{ background: "#191817", borderColor: COR.borda }}>
            <Linha rotulo="Na conta" de={m.saldoAntes} para={m.saldo} />
            <Linha rotulo="Pras contas" de={m.contas[0]} para={m.contas[1]} cor={m.contas[1] <= 0 ? COR.coral : COR.texto} />
            <Linha rotulo="Pros objetivos" de={m.objetivos[0]} para={m.objetivos[1]} cor={m.objetivos[1] <= 0 ? COR.coral : COR.texto} />
            <Linha rotulo="Guardar por dia" de={m.porDia[0]} para={m.porDia[1]} cor={COR.ouro} />
          </div>
          <p className="flex items-start gap-2 text-[14px] leading-snug" style={{ color: COR.sub }}>
            <PiggyBank className="w-4 h-4 shrink-0 mt-0.5" style={{ color: COR.coral }} aria-hidden />
            Já refiz o plano com o que sobrou.{m.objetivos[0] > m.objetivos[1] ? " Tirei primeiro dos objetivos, pra proteger suas contas." : ""} Se o dinheiro voltar, o guardado volta sozinho.
          </p>
          <BotaoPrimario onClick={onEntendi}>Entendi</BotaoPrimario>
          {contas.length > 0 && <BotaoSecundario onClick={() => setPagando(true)}><Receipt className="w-4 h-4" />Usei pra pagar uma conta</BotaoSecundario>}
        </>
      )}
    </Folha>
  );
}
