/* GUARDAR HOJE — a ação principal da aba. Destino em 3 linhas; o resto em folhas.
   06/12 (modelo aprovado): visual "Prioridade de hoje" — valor dourado com a carteira, "valor
   recomendado para guardar" e o botão "Guardei R$ X"; para onde vai, outro valor e próximos dias
   viram links discretos (mesmas folhas, mesmas ações). */
import { useState } from "react";
import { CalendarDays, Check, Flame, PencilLine, RotateCcw, Wallet } from "lucide-react";
import { Skeleton } from "@/shared/ui/skeleton";
import { formatCurrency } from "@/shared/lib/utils";
import { BotaoPrimario, BotaoSecundario, COR, Cartao, Folha, Rotulo, haptic } from "./ui";
import { RegistrarValorFolha, type DiaAlvo } from "./RegistrarValorFolha";
import { ProximosDiasFolha } from "./ProximosDiasFolha";
import type { DiaVM } from "./tipos";

export interface Destino { id: string; nome: string; falta: number; dias: number; porDia: number; coberta: boolean }

interface Props {
  carregando: boolean;
  diaFechado: boolean;
  guardadoHoje: number;
  valor: number;
  contas: number;
  objetivos: number;
  diaDeTrabalho: boolean;
  proximoDia: { label: string; valor: number } | null;
  sequencia: number;
  destinos: Destino[];
  dias: DiaVM[];
  metaBase: number;
  vazio: boolean;
  onGuardei: () => Promise<boolean>;
  onRegistrar: (valor: number, dia: DiaAlvo) => Promise<boolean>;
  onReabrirDia: () => void;
}

const reais = (v: number) => formatCurrency(v).replace(/,00$/, "");
const link = "min-h-9 inline-flex items-center gap-1 text-[12.5px] font-bold rounded-[8px] active:opacity-70";
const quando = (d: Destino) =>
  d.coberta ? "já coberta" : `${reais(d.falta)} em ${d.dias} ${d.dias === 1 ? "dia" : "dias"}`;

export function GuardarHojeCard(p: Props) {
  const [estado, setEstado] = useState<"normal" | "carregando" | "sucesso">("normal");
  const [folha, setFolha] = useState<null | "destinos" | "proximos">(null);
  const [registrar, setRegistrar] = useState<DiaAlvo | null>(null);

  const guardei = async () => {
    setEstado("carregando");
    const ok = await p.onGuardei();
    if (!ok) { setEstado("normal"); return; }
    haptic("sucesso");
    setEstado("sucesso");
    window.setTimeout(() => setEstado("normal"), 900);
  };


  return (
    <Cartao style={{ background: "linear-gradient(170deg,#17130a 0%,#0e0e0d 70%)", borderColor: "rgba(245,184,0,.32)" }}>
      <div className="flex items-center justify-between gap-2">
        <Rotulo>Prioridade de hoje</Rotulo>
        {p.sequencia > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-black" style={{ background: "#2a1205", border: "1px solid rgba(255,122,26,.4)", color: "#ff9d4d" }}>
            <Flame className="w-3.5 h-3.5" strokeWidth={2.4} />{p.sequencia} {p.sequencia === 1 ? "dia" : "dias"} seguidos
          </span>
        )}
      </div>

      {p.carregando ? (
        <Skeleton className="h-12 w-48 mt-2" />
      ) : p.diaFechado && estado !== "sucesso" ? (
        <>
          <p className="text-[22px] leading-tight font-black tabular-nums mt-1.5 flex items-center gap-2" style={{ color: COR.verde }}>
            <Check className="w-6 h-6" strokeWidth={3} />
            {p.guardadoHoje > 0 ? `Guardou ${formatCurrency(p.guardadoHoje)}` : "Dia guardado"}
          </p>
          <p className="text-[14px] mt-0.5" style={{ color: COR.sub }}>Dia fechado. Amanhã aparece o novo valor.</p>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <BotaoSecundario onClick={p.onReabrirDia}><RotateCcw className="w-4 h-4" />Desfazer</BotaoSecundario>
            <BotaoSecundario onClick={() => setFolha("proximos")}><CalendarDays className="w-4 h-4" />Próximos dias</BotaoSecundario>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3 mt-2">
            <p className="text-[28px] leading-none font-black tracking-tight tabular-nums" style={{ color: COR.ouro }}>{formatCurrency(p.valor)}</p>
            <Wallet className="w-6 h-6 shrink-0" strokeWidth={2} style={{ color: COR.ouro }} aria-hidden />
          </div>
          <p className="text-[13.5px] mt-1.5" style={{ color: COR.sub }}>
            {!p.diaDeTrabalho
              ? <>Hoje é seu descanso.{p.proximoDia ? <> Próximo dia de trabalho ({p.proximoDia.label}): <b style={{ color: COR.texto }}>{formatCurrency(p.proximoDia.valor)}</b>.</> : null}</>
              : p.guardadoHoje > 0 ? <>já guardou {formatCurrency(p.guardadoHoje)} hoje</> : "Valor recomendado para guardar"}
          </p>
          {p.vazio ? (
            <p className="text-[14px] mt-3" style={{ color: COR.sub }}>Cadastre uma conta ou um objetivo e a Vant calcula quanto separar por dia.</p>
          ) : p.diaDeTrabalho && (p.valor > 0 || estado === "sucesso") ? (
            <BotaoPrimario className="mt-3" onClick={() => void guardei()} estado={estado}>
              <Check className="w-5 h-5" strokeWidth={3} /> Guardei {reais(p.valor)}
            </BotaoPrimario>
          ) : null}

          {!p.vazio && (
            <div className="flex flex-wrap items-center gap-x-4 mt-2 -mb-1">
              {p.diaDeTrabalho && p.destinos.length > 0 && (
                <button type="button" onClick={() => setFolha("destinos")} className={link} style={{ color: COR.ouro }}>Para onde vai</button>
              )}
              <button type="button" onClick={() => setRegistrar({ label: "hoje", isToday: true })} className={link} style={{ color: COR.sub }}><PencilLine className="w-3.5 h-3.5" />Outro valor</button>
              <button type="button" onClick={() => setFolha("proximos")} className={link} style={{ color: COR.sub }}><CalendarDays className="w-3.5 h-3.5" />Próximos dias</button>
            </div>
          )}
        </>
      )}

      <Folha open={folha === "destinos"} onOpenChange={(o) => !o && setFolha(null)} titulo="Para onde vai o de hoje" subtitulo={`${formatCurrency(p.contas)} nas contas · ${formatCurrency(p.objetivos)} nos objetivos`}>
        <div>
          {p.destinos.map((d) => (
            <div key={d.id} className="flex items-center justify-between gap-3 min-h-[56px] border-b last:border-b-0" style={{ borderColor: "rgba(255,255,255,.06)" }}>
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold" style={{ color: COR.texto }}>{d.nome}</span>
                <span className="block text-[13px]" style={{ color: d.coberta ? COR.verde : COR.sub }}>{quando(d)}</span>
              </span>
              <span className="text-[15px] font-bold tabular-nums shrink-0">{formatCurrency(d.coberta ? 0 : d.porDia)}</span>
            </div>
          ))}
        </div>
      </Folha>

      <ProximosDiasFolha open={folha === "proximos"} onOpenChange={(o) => !o && setFolha(null)} dias={p.dias} metaBase={p.metaBase}
        onEditar={(dia) => { setFolha(null); setRegistrar(dia); }} />

      <RegistrarValorFolha alvo={registrar} onClose={() => setRegistrar(null)} sugerido={registrar?.isToday ? p.valor : 0} onRegistrar={p.onRegistrar} />
    </Cartao>
  );
}
