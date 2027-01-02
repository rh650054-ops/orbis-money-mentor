/* Level 2, "Seus 7 dias": the week's total and its parts, then one bar per day. */
import { COR, Secao } from "@/shared/components/vant-ui";
import type { DiaConc } from "../types";
import { contaDoDia, resumoSemana } from "../lib/conciliacao";
import { reais, rotuloDoDia, statusDoDia, type TomDoDia } from "../lib/textos";
import { BarraPartes, COR_PARTE, Ponto } from "./partes";

const inteiro = (v: number) => reais(Math.round(v));
const COR_TOM: Record<TomDoDia, string> = { ok: COR.ok, pendente: COR.ouro, falta: COR.coral, sobra: COR.ouro, sem_leitura: COR.apagado };

function Quadro({ valor, texto, cor, corValor, tracejada }: { valor: number; texto: string; cor: string; corValor: string; tracejada?: boolean }) {
  return (
    <div className="flex-1 min-w-0 rounded-[13px] px-2.5 py-2.5" style={{ background: "#070707", border: `1px solid ${COR.borda}` }}>
      <p className="flex items-center gap-1.5 text-[11.5px] font-bold whitespace-nowrap" style={{ color: COR.apagado }}><Ponto cor={cor} tracejada={tracejada} />{texto}</p>
      <p className="text-[17px] font-black tabular-nums mt-1 truncate" style={{ color: corValor }}>{inteiro(valor)}</p>
    </div>
  );
}

export function SemanaCard({ dias, hoje }: { dias: DiaConc[]; hoje: string }) {
  const lista = dias.filter((d) => d.fez > 0);
  if (lista.length === 0) return null;
  const t = resumoSemana(lista);
  const maior = Math.max(...lista.map((d) => contaDoDia(d).vendido), 1);

  return (
    <Secao titulo="SEUS 7 DIAS" id="sec-semana">
      <p className="flex items-baseline gap-2"><span className="text-[26px] font-black tabular-nums leading-none tracking-[-.02em]">{inteiro(t.vendido)}</span>
        <span className="text-[13px] font-bold" style={{ color: COR.suave }}>você vendeu</span></p>
      <div className="flex gap-2 mt-3 mb-2">
        <Quadro valor={t.caiu} texto="no banco" cor={COR_PARTE.banco} corValor={COR.ok} />
        <Quadro valor={t.dinheiro} texto="em dinheiro" cor={COR_PARTE.dinheiro} corValor={COR.texto} />
        <Quadro valor={t.falta} texto="falta" cor={COR_PARTE.falta} tracejada corValor={t.falta >= 1 ? COR.coral : COR.apagado} />
      </div>
      {(t.semForma >= 1 || t.sobra >= 1 || t.semLeitura >= 1) && (
        <p className="text-[12px] leading-snug mb-2" style={{ color: COR.apagado }}>
          {[t.semLeitura >= 1 ? `${inteiro(t.semLeitura)} sem leitura do banco` : "", t.semForma >= 1 ? `${inteiro(t.semForma)} sem forma ainda` : "", t.sobra >= 1 ? `${inteiro(t.sobra)} que caíram a mais, pra conferir` : ""].filter(Boolean).join(" · ")}
        </p>
      )}
      {lista.map((d) => {
        const c = contaDoDia(d);
        const ehHoje = d.dia === hoje;
        const s = statusDoDia(c, ehHoje);
        return (
          <div key={d.dia} className="py-2.5" style={{ borderTop: "1px solid #1b1a17" }}>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-baseline gap-2 min-w-0"><b className="text-[14px] font-extrabold whitespace-nowrap">{rotuloDoDia(d.dia, hoje)}</b>
                <span className="text-[12.5px] font-extrabold truncate" style={{ color: COR_TOM[s.tom] }}>{s.texto}</span></span>
              <span className="text-[15.5px] font-black tabular-nums whitespace-nowrap">{reais(c.vendido)}</span>
            </div>
            <div className="mt-1.5" style={{ width: `${Math.max(12, Math.round((c.vendido / maior) * 100))}%` }}>
              <BarraPartes altura={9} partes={[
                { valor: c.caiu ?? 0, cor: COR_PARTE.banco }, { valor: Math.max(0, c.dinheiro - c.sobra), cor: COR_PARTE.dinheiro }, { valor: c.semForma, cor: COR_PARTE.mudo },
                { valor: c.falta, cor: ehHoje ? COR_PARTE.aberto : COR_PARTE.falta, tracejada: true },
                { valor: c.caiu === null ? Math.max(0, c.vendido - c.dinheiro - c.semForma) : 0, cor: COR_PARTE.mudo, tracejada: true }]} />
            </div>
          </div>
        );
      })}
    </Secao>
  );
}
