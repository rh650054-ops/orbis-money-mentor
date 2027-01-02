/* Plans on the Vender tab (Rick, 02/01/2027): three cards side by side in meaning, each with what it
   gives and how many banks come with it: Essencial, Pro Mensal (1), Pro Anual (2). One main button, which
   opens the checkout of the chosen plan (Hotmart, with buyer prefill and partner sck).
   "Essencial + banco" left this comparison; who already has the Essencial still buys the bank alone here.
   Web build only (see vitrine-pro). */
import { useState } from "react";
import { Check, Landmark } from "lucide-react";
import { COR } from "@/shared/components/vant-ui";
import { ESSENCIAL_COM_BANCO, PRECO_BANCO, brl } from "@/components/conectar/pro-lib";
import { BANCO_EXTRA_CHECKOUT, abrirCheckout, getCheckoutUrl, getProCheckoutUrl } from "@/shared/lib/checkout";
import { useCheckoutUrl } from "@/hooks/useCheckoutUrl";
import { ORDEM, PLANOS, type Plano } from "./vitrine-dados";

function Bancos({ n }: { n: number }) {
  return (
    <span className="flex items-center gap-2 mt-3">
      {n === 0 && <span aria-hidden className="w-[26px] h-[26px] rounded-[8px]" style={{ border: "1.5px dashed #3a3832" }} />}
      {Array.from({ length: n }, (_, i) => (
        <span key={i} aria-hidden className="w-[26px] h-[26px] rounded-[8px] grid place-items-center" style={{ background: COR.ouro }}><Landmark className="w-[15px] h-[15px]" strokeWidth={2.4} style={{ color: "#1A1200" }} /></span>
      ))}
      <span className="text-[13.5px] font-extrabold" style={{ color: n ? COR.ouro : COR.apagado }}>{n === 0 ? "Sem banco" : n === 1 ? "Com 1 banco" : `Com ${n} bancos`}</span>
    </span>
  );
}

const Linha = ({ texto, base }: { texto: string; base?: boolean }) => (
  <span className="flex items-start gap-2 py-[3px] text-[13.5px] leading-snug" style={{ color: base ? COR.suave : COR.texto, fontWeight: base ? 500 : 600 }}>
    <Check aria-hidden className="w-4 h-4 mt-[1px] shrink-0" strokeWidth={2.8} style={{ color: base ? COR.apagado : COR.ok }} />{texto}
  </span>
);

function Cartao({ p, escolhido, onClick }: { p: Plano; escolhido: boolean; onClick: () => void }) {
  const d = PLANOS[p];
  return (
    <button type="button" role="radio" aria-checked={escolhido} onClick={onClick}
      className="w-full text-left rounded-[20px] p-4 transition-[background,border-color] duration-200"
      style={{ background: escolhido ? "linear-gradient(165deg,#241a05,#0f0f10 62%)" : COR.card, border: `2px solid ${escolhido ? COR.ouro : COR.borda}` }}>
      <span className="flex items-center gap-2.5">
        <span aria-hidden className="w-[22px] h-[22px] rounded-full grid place-items-center shrink-0" style={{ border: `2px solid ${escolhido ? COR.ouro : "#4a463d"}` }}>
          {escolhido && <i className="w-[11px] h-[11px] rounded-full" style={{ background: COR.ouro }} />}
        </span>
        <span className="flex-1 min-w-0">
          <b className="block text-[16.5px] font-black leading-tight">{d.nome}</b>
          <span className="block text-[12.5px] font-semibold leading-snug" style={{ color: COR.apagado }}>{d.frase}</span>
        </span>
        <span className="text-right shrink-0">
          <span className="block text-[23px] font-black tabular-nums leading-none tracking-[-.02em]" style={{ color: escolhido ? COR.ouro : COR.texto }}>{d.preco}</span>
          <span className="block text-[11px] font-bold mt-0.5" style={{ color: COR.apagado }}>por mês</span>
        </span>
      </span>
      {d.cobranca && (
        <span className="flex items-center justify-between gap-2 mt-3 rounded-[12px] px-3 py-2" style={{ background: "rgba(245,184,0,.1)", border: "1px solid rgba(245,184,0,.35)" }}>
          <b className="text-[14px] font-black">{d.cobranca.valor}</b>
          <span className="text-[12.5px] font-extrabold" style={{ color: COR.ouro }}>{d.cobranca.economia}</span>
        </span>
      )}
      <Bancos n={d.bancos} />
      <span className="block mt-2.5 pt-2" style={{ borderTop: "1px solid #1f1d18" }}>
        {d.inclui && <Linha texto={d.inclui} base />}
        {d.itens.map((t) => <Linha key={t} texto={t} />)}
      </span>
    </button>
  );
}

/** 23/11/2026 (Rick): who has the Essencial can buy only the bank (+R$ 12,90/month, 1 slot). Same path as on /pro. */
function SoOBanco({ abrir }: { abrir: () => void }) {
  return (
    <div className="rounded-[20px] p-4" style={{ background: COR.card, border: `1px solid ${COR.borda}` }}>
      <b className="block text-[15px] font-black">Só quer ligar o banco?</b>
      <span className="block text-[13px] leading-snug mt-1" style={{ color: COR.suave }}>No seu Essencial, cada banco é +{brl(PRECO_BANCO)} por mês: fica {brl(ESSENCIAL_COM_BANCO)}.</span>
      <button type="button" onClick={abrir} className="w-full h-11 rounded-[14px] text-[14px] font-black mt-3" style={{ background: "#121211", border: `1px solid ${COR.ouro}`, color: COR.ouro }}>
        Ligar só o banco · {brl(PRECO_BANCO)} por mês
      </button>
      <span className="block text-[12px] leading-snug mt-2" style={{ color: COR.apagado }}>Pague com o mesmo e-mail da sua conta VANT. A vaga do banco libera em até 1 minuto.</span>
    </div>
  );
}

export function VitrinePlanos({ assinaEssencial }: { assinaEssencial: boolean }) {
  const [plano, setPlano] = useState<Plano>("anual");
  const montar = useCheckoutUrl();
  const comprar = () => abrirCheckout(montar(plano === "essencial" ? getCheckoutUrl() : getProCheckoutUrl(plano)));
  const lista = assinaEssencial ? ORDEM.filter((p) => p !== "essencial") : ORDEM;
  return (
    <>
      <div className="grid gap-2.5">
        {assinaEssencial && (
          <div className="flex items-center justify-between rounded-[20px] p-3.5 opacity-80" style={{ background: COR.card, border: `1px dashed ${COR.borda}` }}>
            <span><b className="block text-[15px] font-black">Essencial</b><span className="block text-[12px] font-bold" style={{ color: COR.suave }}>{PLANOS.essencial.frase}</span></span>
            <span className="text-[10px] font-black tracking-[.1em] rounded-full px-2 py-[3px]" style={{ color: COR.suave, border: "1px solid #3a3426" }}>SEU PLANO</span>
          </div>
        )}
        <div role="radiogroup" aria-label="Planos" className="grid gap-2.5">
          {lista.map((p) => <Cartao key={p} p={p} escolhido={plano === p} onClick={() => setPlano(p)} />)}
        </div>
        {assinaEssencial && BANCO_EXTRA_CHECKOUT && <SoOBanco abrir={() => abrirCheckout(montar(`${BANCO_EXTRA_CHECKOUT}&sck=banco_avulso`))} />}
      </div>
      <div className="grid grid-cols-3 gap-1.5 mt-5">
        {[["🔒", "Senha do banco nunca passa pela VANT"], ["🏛️", "Open Finance regulado pelo Banco Central"], ["↩️", "7 dias de garantia"]].map(([ic, t]) => (
          <div key={t} className="rounded-[12px] px-1.5 py-2 text-center text-[11px] leading-tight" style={{ background: "#0b0b0c", border: `1px solid ${COR.borda}`, color: COR.suave }}><b className="block text-[16px] mb-0.5">{ic}</b>{t}</div>
        ))}
      </div>
      <div className="sticky bottom-[calc(62px+max(env(safe-area-inset-bottom),0.5rem))] md:bottom-0 z-[3] -mx-1 px-1 pt-4 pb-2 mt-2" style={{ background: "linear-gradient(180deg,rgba(0,0,0,0),#000 38%)" }}>
        <button type="button" onClick={comprar} className="vv-brilho w-full rounded-[16px] py-[15px] text-[15.5px] font-black active:translate-y-[1px]"
          style={{ color: "#111", background: "linear-gradient(180deg,#FFF1B3 0%,#FFC800 55%,#D9A800 100%)", boxShadow: "0 10px 26px -10px rgba(255,200,0,.9)" }}>
          {PLANOS[plano].cta}
        </button>
        <p className="text-[12.5px] font-semibold text-center mt-1.5" style={{ color: COR.suave }}>{PLANOS[plano].rodape}</p>
      </div>
    </>
  );
}
