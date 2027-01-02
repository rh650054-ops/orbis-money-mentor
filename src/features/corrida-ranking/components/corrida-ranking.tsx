/* "Seu lugar no ranking" (Rick, 27/12/2026): at the end of every DEFCON the person goes up passing one by
   one, or down if somebody passed them, with the photo of each one and a note per person.
   29/12: the same lines of the real ranking, the shield of the league on top, and the league changing on the way. */
import { useEffect, useMemo, useState } from "react";
import confetti from "canvas-confetti";
import { ChevronDown, ChevronUp, Volume2, VolumeX } from "lucide-react";
import { AvatarRanking, nomeCurto } from "@/components/ranking/AvatarRanking";
import { getTier } from "@/components/ranking/tier";
import { formatCurrency } from "@/shared/lib/utils";
import { useReducedMotion } from "@/shared/motion";
import { indiceDe, totalEm, vendasPraPassar, vizinho } from "../lib/movimento";
import { ligarSom, prepararSom, somLigado } from "../lib/som";
import { useCorrida } from "../lib/use-corrida";
import type { Corrida } from "../types";
import { CartaoCorrida, CartaoDaPessoa } from "./cartao-corrida";

const ALTURA = 63; // one line of the ranking + the gap
const VERDE = "#3DD68C", VERMELHO = "#E5737F";
interface Props { corrida: Corrida; porVenda: number; exemplo?: boolean; botao?: string; onFim: () => void }

export function CorridaRanking({ corrida: c, porVenda, exemplo = false, botao = "Ver meu relatório", onFim }: Props) {
  const { o, fim } = useCorrida(c.antes, c.depois);
  const calmo = useReducedMotion();
  const [som, setSom] = useState(somLigado);
  const porIndice = useMemo(() => new Map(c.pessoas.map((p) => [indiceDe(p.lugar, c.depois), p])), [c]);
  const totais = useMemo(() => new Map([...porIndice].map(([j, p]) => [j, p.total])), [porIndice]);
  const desce = c.depois > c.antes;
  const lugar = Math.round(o);
  const andou = Math.abs(lugar - c.antes);
  const tier = getTier(lugar);
  const mudouDeLiga = fim && tier.label !== getTier(c.antes).label;
  const naFrente = c.pessoas.find((p) => p.lugar === c.depois - 1);
  const falta = naFrente ? Math.max(0, naFrente.total - c.total) : 0;
  const vendas = naFrente ? vendasPraPassar(falta, porVenda) : 0;
  const perto = Array.from({ length: 11 }, (_, i) => Math.floor(o) - 5 + i);
  const eu = useMemo(() => ({ nome: c.nome ?? "Você", foto: c.foto, verificado: c.verificado }), [c]);
  const subiu = fim && !desce && c.antes !== c.depois;

  useEffect(() => {
    if (!subiu || calmo) return;
    const cores = [getTier(c.depois).color, "#FFFFFF", "#F5B800"];
    const chuva = (x: number, angulo: number) => void confetti({ particleCount: 46, angle: angulo, spread: 62, startVelocity: 42, ticks: 150, scalar: 0.9, origin: { x, y: 0.62 }, colors: cores, disableForReducedMotion: true });
    chuva(0, 62); chuva(1, 118);
  }, [subiu, calmo, c.depois]);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overflow-x-hidden bg-black text-[#F4F1EA] font-body" style={{ ["--vant-rgb" as string]: rgbDe(tier.color) }}>
      {/* the light of the league, that changes with it */}
      <div aria-hidden className="fixed inset-x-0 top-0 h-[70vh] pointer-events-none overflow-hidden">
        <span className="absolute inset-0 transition-[background] duration-700" style={{ background: `radial-gradient(75% 55% at 50% 0%, rgba(${rgbDe(tier.color)},.30), transparent 72%)` }} />
        <span className="vant-raios absolute left-1/2 -top-[150px] w-[560px] h-[560px]" style={{ transform: "translateX(-50%)", background: `repeating-conic-gradient(rgba(${rgbDe(tier.color)},.13) 0deg 6deg, transparent 6deg 18deg)`, maskImage: "radial-gradient(circle, #000 12%, transparent 62%)", WebkitMaskImage: "radial-gradient(circle, #000 12%, transparent 62%)" }} />
      </div>

      <div className="relative mx-auto max-w-md min-h-full flex flex-col px-4 text-center" style={{ paddingTop: "calc(env(safe-area-inset-top) + 12px)", paddingBottom: "calc(env(safe-area-inset-bottom) + 20px)" }}>
        <div className="flex items-center">
          <span className="w-11" />
          <p className="flex-1 text-[11px] font-extrabold uppercase tracking-[.14em]" style={{ color: exemplo ? VERDE : "#B9B3A6" }}>{exemplo ? "Treino · números de exemplo" : "Seu lugar no ranking do mês"}</p>
          <button type="button" aria-label={som ? "Desligar o som" : "Ligar o som"} aria-pressed={som} className="w-11 h-11 flex items-center justify-center" style={{ color: "#8F897C" }}
            onClick={() => { ligarSom(!som); setSom(!som); prepararSom(); }}>
            {som ? <Volume2 size={20} /> : <VolumeX size={20} />}
          </button>
        </div>

        <div className="flex items-center justify-center gap-4">
          <img key={tier.label} src={tier.icon} alt="" className="vant-estoura flex-none object-contain" style={{ width: "clamp(64px, 11dvh, 96px)", height: "clamp(64px, 11dvh, 96px)", filter: `drop-shadow(0 0 18px ${tier.glow})` }} />
          <div className="text-left">
            <p className="text-[11px] font-black tracking-[.18em]" style={{ color: tier.color }}>LIGA {tier.label}</p>
            <p className="orbis-num font-black leading-none tracking-[-.04em] text-[32px] mt-1" style={{ color: tier.color, textShadow: `0 0 26px ${tier.glow}` }}>{lugar}º</p>
          </div>
        </div>
        <div className="min-h-[34px] mt-3" aria-live={fim ? "polite" : "off"}>
          {andou > 0 ? (
            <p className="inline-flex items-center gap-1 rounded-full pl-2 pr-3.5 py-1.5 text-[14px] font-extrabold" style={{ color: desce ? VERMELHO : VERDE, background: desce ? "rgba(229,115,127,.13)" : "rgba(61,214,140,.13)", border: `1px solid ${desce ? "rgba(229,115,127,.45)" : "rgba(61,214,140,.45)"}` }}>
              {desce ? <ChevronDown size={18} strokeWidth={3} aria-hidden /> : <ChevronUp size={18} strokeWidth={3} aria-hidden />}
              <span>{desce ? `${andou} ${andou > 1 ? "passaram" : "passou"} você` : `passou ${andou} ${andou > 1 ? "pessoas" : "pessoa"}`}</span>
            </p>
          ) : fim ? <p className="text-[15px] font-extrabold" style={{ color: VERDE }}>Você segurou o seu lugar</p> : null}
        </div>

        <div className="relative overflow-hidden -mx-2 px-2 mt-1" style={{ height: "clamp(200px, min(46dvh, 100dvh - 385px - env(safe-area-inset-top) - env(safe-area-inset-bottom)), 440px)", maskImage: "linear-gradient(transparent, #000 16%, #000 84%, transparent)", WebkitMaskImage: "linear-gradient(transparent, #000 16%, #000 84%, transparent)" }}>
          <div className="absolute inset-x-3 inset-y-0">
            {perto.map((j) => {
              const p = porIndice.get(j);
              const { d, lugar: l } = vizinho(j, o);
              if (!p || Math.abs(d) > 4) return null;
              return <CartaoCorrida key={j} indice={j} lugar={l} pessoa={p} tier={getTier(l)} d={d} altura={ALTURA} esconde={desce && d > 0 && p.lugar < c.depois} />;
            })}
            <CartaoDaPessoa lugar={lugar} tier={tier} sentido={c.antes === c.depois ? 0 : desce ? -1 : 1} correndo={!fim && c.antes !== c.depois} chegou={fim}
              pessoa={{ ...eu, total: totalEm(o, c.antes, c.depois, c.sem_hoje, c.total, totais) }}
              legenda={fim && naFrente ? `${tier.label} · faltam ${formatCurrency(falta)} pra ${nomeCurto(naFrente.nome)}` : tier.label} />
          </div>
        </div>

        <div className={`flex-1 flex flex-col justify-end ${fim ? "vant-sobe" : ""}`} style={{ opacity: fim ? 1 : 0, pointerEvents: fim ? "auto" : "none" }}>
          {mudouDeLiga && <p className="pt-3 text-[15px] font-black" style={{ color: tier.color }}>{desce ? "Você caiu pra" : "Você subiu pra"} liga {tier.label}</p>}
          {naFrente ? (
            <div className="my-4 flex items-center gap-3.5 rounded-[18px] px-4 py-3.5 text-left" style={{ background: "linear-gradient(160deg,#1C1608,#0E0E10 65%)", border: "1px solid rgba(245,184,0,.4)" }}>
              <span aria-hidden className="flex-none"><AvatarRanking url={naFrente.foto} name={naFrente.nome} icon={getTier(c.depois - 1).icon} imgClassName="w-12 h-12 rounded-full object-cover border-2" imgStyle={{ borderColor: getTier(c.depois - 1).color }} iconClassName="w-12 h-12 object-contain" /></span>
              <div className="min-w-0">
                <p className="text-[22px] font-black tracking-[-.03em] leading-tight">{porVenda <= 0 ? `faltam R$ ${Math.ceil(Math.max(1, falta)).toLocaleString("pt-BR")}` : vendas === 1 ? "falta 1 venda" : `faltam ${vendas} vendas`}</p>
                <p className="text-[14px] truncate" style={{ color: "#B9B3A6" }}>{`${desce ? "pra subir de novo e passar" : "e você passa"} ${nomeCurto(naFrente.nome)}`}</p>
              </div>
            </div>
          ) : c.depois === 1 && <p className="py-5 text-[24px] font-black">Ninguém na sua frente.</p>}
          <button type="button" className="orbis-cta w-full" onClick={onFim} disabled={!fim}>{botao}</button>
        </div>
        {!fim && <button type="button" onClick={onFim} className="h-11 text-[13px] font-semibold" style={{ color: "#8F897C" }}>pular</button>}
      </div>
    </div>
  );
}

const rgbDe = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(",");
