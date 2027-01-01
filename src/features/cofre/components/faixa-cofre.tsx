/* The vault strip of Planejar and Raio-X: the balance of the chosen account, one state at a time. */
import type { ReactNode } from "react";
import { Check, ChevronRight, Clock3, PiggyBank, TriangleAlert } from "lucide-react";
import { BotaoPrimario, BotaoSecundario, COR, haptic } from "@/components/financas/planejar/ui";
import { formatCurrency } from "@/shared/lib/utils";
import type { Cofre, LeituraCofre } from "../types";
import { situacaoDoCofre, type Situacao } from "../lib/cofre";
import { nomeDoCofre } from "../lib/opcoes";

export const reais = (v: number) => formatCurrency(v).replace(/,00$/, "");
const fuso = { timeZone: "America/Sao_Paulo" } as const;
export const quandoLeu = (iso: string | null, agora = new Date()): string => {
  if (!iso) return "";
  const d = new Date(iso);
  const dia = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", ...fuso });
  return dia === agora.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", ...fuso })
    ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", ...fuso }) : dia;
};

const TOM: Record<Situacao, { cor: string; fundo: string; borda: string; icone: typeof Check }> = {
  bate: { cor: COR.verde, fundo: "rgba(61,214,140,.12)", borda: "rgba(61,214,140,.32)", icone: Check },
  sobrando: { cor: COR.verde, fundo: "rgba(61,214,140,.12)", borda: "rgba(61,214,140,.32)", icone: Check },
  esperando: { cor: COR.sub, fundo: "#1f1f1f", borda: COR.borda, icone: Clock3 },
  venda_junto: { cor: "#F0A83A", fundo: "rgba(245,184,0,.12)", borda: "rgba(245,184,0,.32)", icone: TriangleAlert },
  parado: { cor: "#F0A83A", fundo: "rgba(245,184,0,.12)", borda: "rgba(245,184,0,.32)", icone: TriangleAlert },
};

interface Props {
  cofre: Cofre;
  leitura: LeituraCofre;
  marcado: number;
  nasContas: number;
  nosObjetivos: number;
  /** how much still fits in open bills and goals: the offer never goes past it */
  cabe?: number;
  desconectado: boolean;
  onAbrir: () => void;
  onAutorizar: () => void;
  onGuardarSobra?: (valor: number) => void;
}

function Parte({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <span className="flex items-baseline justify-between gap-2 rounded-[10px] px-3 py-2" style={{ background: "#191817" }}>
      <span className="text-[12.5px]" style={{ color: COR.sub }}>{rotulo}</span>
      <b className="text-[14px] font-black tabular-nums" style={{ color: COR.texto }}>{reais(valor)}</b>
    </span>
  );
}

export function FaixaCofre(p: Props) {
  const { situacao, valor } = situacaoDoCofre(p.cofre, p.leitura, p.marcado);
  const tom = TOM[situacao];
  const Icone = tom.icone;
  const leu = quandoLeu(p.cofre.lido_em);
  const recado: Record<Situacao, ReactNode> = {
    bate: <>Bate com o guardado · <span className="whitespace-nowrap">conferido {leu}</span></>,
    sobrando: <>{reais(valor)} a mais do que você marcou</>,
    esperando: <>Esperando o banco mostrar mais {reais(valor)}</>,
    venda_junto: <>Aqui tem venda junto. Só aviso se faltar.</>,
    parado: <>{leu ? `Sem leitura nova desde ${leu}.` : "O banco ainda não mandou o saldo."} Não mexi em nada.</>,
  };
  const oferta = Math.min(valor, p.cabe ?? 0);
  return (
    <section aria-label="Seu cofre" className="orbis-card-in rounded-[18px] border p-3.5 flex flex-col gap-3" style={{ background: "#0e0e10", borderColor: tom.borda }}>
      <button type="button" onClick={() => { haptic(); p.onAbrir(); }} aria-label="Trocar o cofre" className="w-full flex items-center gap-3 text-left active:opacity-75">
        <span className="w-11 h-11 rounded-[13px] shrink-0 flex items-center justify-center" style={{ background: tom.fundo }}>
          <PiggyBank className="w-5 h-5" strokeWidth={2.1} style={{ color: tom.cor }} aria-hidden />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[12px] font-black uppercase tracking-[.12em] truncate" style={{ color: COR.mute }}>Seu cofre · {nomeDoCofre(p.cofre.tipo, p.cofre.banco)}</span>
          <span className="block text-[19px] font-black tabular-nums leading-tight" style={{ color: COR.texto }}>
            {p.leitura.saldo === null ? "Saldo não chegou" : `${reais(p.leitura.saldo)} ${situacao === "parado" ? "na última leitura" : p.cofre.tipo === "caixinha" ? "guardados" : "na conta"}`}
          </span>
          <span className="mt-0.5 flex items-start gap-1.5 text-[12.5px] font-bold leading-snug" style={{ color: tom.cor }}>
            <Icone className="w-3.5 h-3.5 shrink-0 mt-[2px]" strokeWidth={2.8} aria-hidden /><span>{recado[situacao]}</span>
          </span>
        </span>
        <ChevronRight className="w-4 h-4 shrink-0" strokeWidth={2.4} style={{ color: "#5c5850" }} aria-hidden />
      </button>
      {situacao !== "parado" && (
        <div className="grid grid-cols-2 gap-2"><Parte rotulo="Contas" valor={p.nasContas} /><Parte rotulo="Objetivos" valor={p.nosObjetivos} /></div>
      )}
      {situacao === "parado" && p.desconectado && <BotaoPrimario onClick={p.onAutorizar}>Autorizar de novo no app do banco</BotaoPrimario>}
      {situacao === "sobrando" && p.onGuardarSobra && oferta > 0.5 && (
        <BotaoSecundario onClick={() => p.onGuardarSobra?.(oferta)}>Guardar {reais(oferta)} também</BotaoSecundario>
      )}
    </section>
  );
}
