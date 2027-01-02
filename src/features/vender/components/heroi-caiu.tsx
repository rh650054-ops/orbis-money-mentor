/* Level 1, with a bank: what entered the bank today, and the parts that add up to what was sold. */
import type { ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { horaBR } from "@/components/conectar/pluggy";
import { COR } from "@/shared/components/vant-ui";
import type { DiaConc } from "../types";
import { contaDoDia } from "../lib/conciliacao";
import { apoioDaFalta, avisoDaSobra, origemDasEntradas, reais } from "../lib/textos";
import { BarraPartes, COR_PARTE, LinhaParte, LinhaTotal } from "./partes";
import { NumeroHeroi } from "./numero-heroi";

interface Props {
  dia: DiaConc; ehHoje: boolean; ultimaLeitura: string | null; bancos: (string | null)[];
  dicas: string[]; atualizando: boolean; onAtualizar: () => void;
  /** every sales bank is waiting for the seller: today's entries did not arrive */
  semLeitura?: boolean;
}

function BotaoAtualizar({ atualizando, onAtualizar }: Pick<Props, "atualizando" | "onAtualizar">) {
  return (
    <button type="button" onClick={onAtualizar} disabled={atualizando} aria-label="Atualizar agora"
      className="h-8 px-2.5 rounded-[10px] inline-flex items-center gap-1.5 text-[11.5px] font-extrabold transition-transform duration-100 active:scale-[0.97] disabled:opacity-60"
      style={{ background: "#141416", border: `1px solid ${COR.borda}`, color: COR.texto }}>
      <RefreshCw className={`w-3.5 h-3.5 ${atualizando ? "animate-spin" : ""}`} /> {atualizando ? "Lendo…" : "Atualizar"}
    </button>
  );
}

const Aviso = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <div className="flex gap-2.5 mt-3.5 rounded-[14px] px-3 py-3" style={{ background: `${COR.ouro}14`, border: `1px solid ${COR.ouro}4d` }}>
    <AlertTriangle className="w-5 h-5 shrink-0" style={{ color: COR.ouro }} />
    <div className="min-w-0">
      <p className="text-[14.5px] font-black leading-snug" style={{ color: COR.ouro }}>{titulo}</p>
      <p className="text-[12.5px] leading-snug mt-0.5" style={{ color: COR.suave }}>{children}</p>
    </div>
  </div>
);

export function HeroiCaiu({ dia, ehHoje, ultimaLeitura, bancos, dicas, atualizando, onAtualizar, semLeitura }: Props) {
  const c = contaDoDia(semLeitura ? { ...dia, caiu: null } : dia);
  const mudo = c.caiu === null;
  const cor = mudo ? "#9a948a" : COR.ok;
  const quando = ehHoje ? "HOJE" : `${dia.dia.slice(8, 10)}/${dia.dia.slice(5, 7)}`;
  const aviso = avisoDaSobra(c, ehHoje);
  const naoLido = mudo ? Math.max(0, c.vendido - c.dinheiro - c.semForma) : 0;

  return (
    <section aria-label="O que caiu no banco" className="rounded-[22px] p-[18px]"
      style={{ background: `linear-gradient(170deg, ${cor}26, ${COR.card} 52%)`, border: `1px solid ${cor}59` }}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-black tracking-[.14em]" style={{ color: cor }}>{mudo ? `${quando}, SEM LEITURA` : `CAIU NO BANCO ${ehHoje ? "HOJE" : `EM ${quando}`}`}</p>
          <p className="text-[12px] font-semibold mt-0.5" style={{ color: COR.apagado }}>{ultimaLeitura ? `Lido às ${horaBR(ultimaLeitura)}` : "Aguardando o banco"}</p>
        </div>
        {!semLeitura && <BotaoAtualizar atualizando={atualizando} onAtualizar={onAtualizar} />}
      </div>

      <div className="mt-2.5"><NumeroHeroi valor={c.caiu} cor={cor} /></div>
      <p className="text-[14px] font-semibold mt-0.5" style={{ color: COR.suave }}>{mudo ? "O que caiu ainda não chegou na VANT" : origemDasEntradas(dia)}</p>

      {c.vendido > 0 ? (
        <>
          <div className="mt-3.5">
            <BarraPartes partes={[
              { valor: c.caiu ?? 0, cor: COR_PARTE.banco }, { valor: Math.max(0, c.dinheiro - c.sobra), cor: COR_PARTE.dinheiro },
              { valor: c.semForma, cor: COR_PARTE.mudo }, { valor: c.falta, cor: COR_PARTE.aberto, tracejada: true }, { valor: naoLido, cor: COR_PARTE.mudo, tracejada: true },
            ]} />
          </div>
          <div className="mt-2">
            {!mudo && <LinhaParte cor={COR_PARTE.banco} nome="Caiu no banco" valor={reais(c.caiu ?? 0)} corValor={COR.ok} />}
            {c.dinheiro > 0 && <LinhaParte cor={COR_PARTE.dinheiro} nome="Em dinheiro, você marcou" valor={reais(c.dinheiro)} />}
            {c.semForma > 0 && <LinhaParte cor={COR_PARTE.mudo} nome="Sem forma ainda" apoio="Você diz no fechamento o que foi em dinheiro" valor={reais(c.semForma)} />}
            {naoLido > 0 && <LinhaParte cor={COR_PARTE.mudo} tracejada nome="Em Pix e cartão, você marcou" valor={reais(naoLido)} />}
            {c.falta > 0 && <LinhaParte cor={COR_PARTE.aberto} tracejada nome="Ainda não caiu" apoio={apoioDaFalta(ehHoje, bancos)} valor={reais(c.falta)} corValor={COR.ouro} />}
            {c.sobra > 0 && <LinhaParte cor={COR_PARTE.aberto} tracejada nome={c.dinheiro > 0 ? "Pode estar contado 2 vezes" : "Caiu a mais"} valor={`− ${reais(c.sobra)}`} corValor={COR.ouro} />}
            <LinhaTotal nome={ehHoje ? "Você vendeu hoje" : "Você vendeu"} valor={reais(c.vendido)} />
          </div>
        </>
      ) : <p className="text-[13px] mt-3" style={{ color: COR.apagado }}>Nenhuma venda lançada. Lance no Foco pra comparar com o banco.</p>}

      {aviso && <Aviso titulo={aviso.titulo}>{aviso.apoio}</Aviso>}
      {dicas[0] && <p className="text-[12px] leading-snug mt-2.5 rounded-xl px-3 py-2" style={{ background: "rgba(0,0,0,.35)", color: COR.suave }}>{dicas[0]}</p>}
    </section>
  );
}
