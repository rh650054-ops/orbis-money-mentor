/* The offers of the free days (Rick, 27/12/2026): the main one at the end of the 2nd day with sales, and a
   reminder on the last free day. Never shown where the app of the store cannot sell. */
import { EscolhaPlano } from "@/components/jornada/EscolhaPlano";
import { reais } from "../lib/dias";
import { planoInicial, vendaMedia } from "../lib/fechamento";
import type { ResumoComeco } from "../types";
import { Casca, Fantasma, Titulo } from "./casca";
import { Caixa, COR, Linha, Rotulo } from "./pecas";

export function OfertaPrincipal({ resumo, onDepois }: { resumo: ResumoComeco; onDepois: () => void }) {
  const acabaHoje = !!resumo.fim && resumo.hoje >= resumo.fim;
  return (
    <Casca rodape={<Fantasma claro onClick={onDepois}>{acabaHoje ? "decidir amanhã" : "decidir depois, ainda tenho teste"}</Fantasma>}>
      <Rotulo cor={COR.ouro}>Seus {resumo.dias_vendidos} dias com a VANT</Rotulo>
      <div className="mt-3 text-left">
        <EscolhaPlano inicial={planoInicial(resumo)} porVenda={vendaMedia(resumo)} titulo={resumo.gasto < resumo.vendido ? `Você vendeu ${reais(resumo.vendido)} e sobrou ${reais(resumo.vendido - resumo.gasto)}.` : `Você vendeu ${reais(resumo.vendido)} com a VANT.`} />
      </div>
    </Casca>
  );
}

export function UltimoDia({ resumo, metaMensal, onPlano, onDepois }: { resumo: ResumoComeco; metaMensal: number; onPlano: () => void; onDepois: () => void }) {
  return (
    <Casca rodape={<><button type="button" className="orbis-cta w-full" onClick={onPlano}>ESCOLHER MEU PLANO</button><Fantasma onClick={onDepois}>decidir amanhã</Fantasma></>}>
      <Rotulo cor={COR.ouro}>Último dia grátis</Rotulo>
      <div className="mt-2"><Titulo linha="Amanhã a VANT te espera." ouro="Só falta o plano." /></div>
      <div className="mt-6 space-y-3">
        <Caixa ouro>
          <Rotulo cor={COR.ok}>Fica guardado</Rotulo>
          <div className="mt-1">
            <Linha nome="Suas vendas" valor={reais(resumo.vendido)} />
            {resumo.lugar != null && <Linha nome="Seu lugar no ranking" valor={`${resumo.lugar}º`} />}
            {metaMensal > 0 && <Linha nome="Seu plano do mês" valor={reais(metaMensal)} />}
          </div>
        </Caixa>
        <Caixa><Rotulo cor={COR.ruim}>Para sem plano</Rotulo><p className="text-[15px] mt-1" style={{ color: COR.sub }}>DEFCON, ranking e relatório de novos dias.</p></Caixa>
      </div>
    </Casca>
  );
}
