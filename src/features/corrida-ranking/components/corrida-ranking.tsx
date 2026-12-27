/* "Seu lugar no ranking" (Rick, 27/12/2026): at the end of every DEFCON the person goes up passing one by
   one, or down if somebody passed them, with the photo of each one and a note per person. */
import { useMemo, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { nomeCurto } from "@/components/ranking/AvatarRanking";
import { indiceDe, vendasPraPassar, vizinho } from "../lib/movimento";
import { ligarSom, prepararSom, somLigado } from "../lib/som";
import { useCorrida } from "../lib/use-corrida";
import type { Corrida } from "../types";
import { CartaoCorrida, CartaoDaPessoa } from "./cartao-corrida";

const ALTURA = 60;
interface Props { corrida: Corrida; porVenda: number; exemplo?: boolean; botao?: string; onFim: () => void }

export function CorridaRanking({ corrida: c, porVenda, exemplo = false, botao = "Ver meu relatório", onFim }: Props) {
  const { o, fim } = useCorrida(c.antes, c.depois);
  const [som, setSom] = useState(somLigado);
  const porIndice = useMemo(() => new Map(c.pessoas.map((p) => [indiceDe(p.lugar, c.depois), p])), [c]);
  const desce = c.depois > c.antes;
  const lugar = Math.round(o);
  const andou = Math.abs(lugar - c.antes);
  const parte = c.antes === c.depois ? 1 : Math.abs(o - c.antes) / Math.abs(c.antes - c.depois);
  const naFrente = c.pessoas.find((p) => p.lugar === c.depois - 1);
  const vendas = naFrente ? vendasPraPassar(naFrente.total - c.total, porVenda) : 0;
  const perto = Array.from({ length: 11 }, (_, i) => Math.floor(o) - 5 + i);
  const cor = desce ? "#E5737F" : "#F5B800";
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto text-[#F4F1EA] font-body" style={{ background: "#070603" }}>
      <div className="mx-auto max-w-md min-h-full flex flex-col px-5 text-center" style={{ paddingTop: "calc(env(safe-area-inset-top) + 20px)", paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}>
        <div className="flex items-center">
          <span className="w-11" />
          <p className="flex-1 text-[11px] font-extrabold uppercase tracking-[.14em]" style={{ color: exemplo ? "#3DD68C" : "#B9B3A6" }}>{exemplo ? "Treino · números de exemplo" : "Seu lugar no ranking do mês"}</p>
          <button type="button" aria-label={som ? "Desligar o som" : "Ligar o som"} aria-pressed={som} className="w-11 h-11 flex items-center justify-center" style={{ color: "#8F897C" }}
            onClick={() => { ligarSom(!som); setSom(!som); prepararSom(); }}>
            {som ? <Volume2 size={20} /> : <VolumeX size={20} />}
          </button>
        </div>
        <p className="orbis-num font-black leading-none tracking-[-.05em] text-[32px] mt-2" style={{ color: cor, textShadow: `0 0 40px ${desce ? "rgba(229,115,127,.4)" : "rgba(245,184,0,.45)"}` }}>{lugar}º</p>
        <p className="min-h-[24px] mt-2 text-[15px] font-extrabold" style={{ color: desce ? "#E5737F" : "#3DD68C" }} aria-live={fim ? "polite" : "off"}>
          {andou > 0 ? (desce ? `▼ ${andou} ${andou > 1 ? "passaram" : "passou"} você` : `▲ passou ${andou} ${andou > 1 ? "pessoas" : "pessoa"}`) : fim ? "Você segurou o seu lugar" : ""}
        </p>
        <div className="relative overflow-hidden mt-3 h-[max(270px,46dvh)] max-h-[420px]">
          {perto.map((j) => {
            const p = porIndice.get(j);
            const { d, lugar: l } = vizinho(j, o);
            return p && Math.abs(d) <= 4 ? <CartaoCorrida key={j} lugar={l} nome={nomeCurto(p.nome) || "Vendedor"} foto={p.foto} total={p.total} d={d} altura={ALTURA} /> : null;
          })}
          <CartaoDaPessoa lugar={lugar} foto={c.foto} total={c.sem_hoje + (c.total - c.sem_hoje) * parte} desce={desce} />
        </div>
        <div className="flex-1 flex flex-col justify-end transition-opacity duration-300" style={{ opacity: fim ? 1 : 0, pointerEvents: fim ? "auto" : "none" }}>
          {naFrente ? (
            <div className="py-5">
              <p className="text-[15px]" style={{ color: "#B9B3A6" }}>{desce ? "Pra subir de novo," : "Pra passar o próximo,"}</p>
              <p className="text-[32px] font-black tracking-[-.03em] leading-tight">{porVenda <= 0 ? `faltam R$ ${Math.ceil(Math.max(1, naFrente.total - c.total)).toLocaleString("pt-BR")}` : vendas === 1 ? "falta 1 venda" : `faltam ${vendas} vendas`}</p>
              <p className="text-[14px]" style={{ color: "#B9B3A6" }}>e você passa {nomeCurto(naFrente.nome) || "quem está na frente"}</p>
            </div>
          ) : c.depois === 1 && <p className="py-5 text-[24px] font-black">Ninguém na sua frente.</p>}
          <button type="button" className="orbis-cta w-full" onClick={onFim} disabled={!fim}>{botao}</button>
        </div>
        {!fim && <button type="button" onClick={onFim} className="h-11 text-[13px] font-semibold" style={{ color: "#8F897C" }}>pular</button>}
      </div>
    </div>
  );
}
