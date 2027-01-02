/* After every flavour was counted: does what left the box match what was sold in the app? */
import { Check } from "lucide-react";
import type { Motivo } from "../types";

const MOTIVOS: { id: Motivo; rotulo: string }[] = [
  { id: "brinde_perda", rotulo: "Brinde ou perda" }, { id: "venda_esquecida", rotulo: "Venda que esqueci" }, { id: "nao_sei", rotulo: "Não sei" },
];

export function AvisoDiferenca({ diferenca, saiu, motivo, onMotivo, pegouMais, onPegouMais }: {
  diferenca: number; saiu: number; motivo: Motivo | null; onMotivo: (m: Motivo) => void; pegouMais: boolean; onPegouMais: () => void;
}) {
  if (diferenca === 0) {
    return (
      <div className="rounded-[14px] px-3.5 py-3 flex items-center gap-2.5" style={{ background: "rgba(61,214,140,.10)", border: "1px solid rgba(61,214,140,.35)" }}>
        <Check className="w-5 h-5 shrink-0" strokeWidth={3} style={{ color: "#3DD68C" }} />
        <p className="text-[14px] font-bold" style={{ color: "#3DD68C" }}>Fechou certinho: {saiu} {saiu === 1 ? "saiu" : "saíram"} e {saiu} {saiu === 1 ? "foi vendida" : "foram vendidas"}.</p>
      </div>
    );
  }
  const n = Math.abs(diferenca);
  const caixa = { background: "rgba(245,184,0,.08)", border: "1px solid rgba(245,184,0,.35)" };
  if (diferenca < 0) {
    return (
      <div className="rounded-[14px] px-3.5 py-3" style={caixa}>
        <p className="text-[14px] font-bold leading-snug">Você vendeu {n} a mais do que saiu da caixa.</p>
        <p className="text-[12.5px] mt-1" style={{ color: "#c9c3b6" }}>Confere a contagem, ou pegou mais mercadoria no meio do dia?</p>
        {!pegouMais && <button type="button" onClick={onPegouMais} className="h-11 px-4 mt-2.5 rounded-full text-[13px] font-extrabold" style={{ background: "#F5B800", color: "#1A1200" }}>Peguei mais</button>}
      </div>
    );
  }
  return (
    <div className="rounded-[14px] px-3.5 py-3" style={caixa}>
      <p className="text-[14px] font-bold leading-snug">{n === 1 ? "Saiu 1 a mais" : `Saíram ${n} a mais`} do que você vendeu no app.</p>
      <div role="radiogroup" aria-label="O que foi" className="flex flex-wrap gap-2 mt-2.5">
        {MOTIVOS.map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={motivo === m.id} onClick={() => onMotivo(m.id)} className="h-11 px-3.5 rounded-full text-[13px] font-bold"
            style={motivo === m.id ? { background: "#F5B800", color: "#1A1200" } : { border: "1px solid rgba(255,255,255,.2)", color: "#F4F1EA" }}>{m.rotulo}</button>
        ))}
      </div>
      {motivo === "venda_esquecida" && <p className="text-[12.5px] mt-2.5" style={{ color: "#c9c3b6" }}>O estoque já fica certo. Pra entrar no dinheiro, toque em <b style={{ color: "#F4F1EA" }}>Voltar (+1h)</b> e lance a venda.</p>}
    </div>
  );
}
