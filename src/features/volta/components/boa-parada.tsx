/* "Dei uma parada": VANT stops calling, and says the plan goes on, so nobody thinks it was cancelled. */
import { Caixa, Casca, Linha, Rotulo, Titulo } from "@/features/comeco";
import { unidades } from "../lib/textos";
import type { Volta } from "../types";

export function BoaParada({ v, salvando, onInicio, onDesfazer }: { v: Volta; salvando: boolean; onInicio: () => void; onDesfazer: () => void }) {
  return (
    <Casca rodape={
      <>
        <button type="button" className="orbis-cta w-full" onClick={onInicio}>IR PRO INÍCIO</button>
        <button type="button" disabled={salvando} className="w-full min-h-[44px] mt-3 text-[14px] font-semibold text-[#A39D90] disabled:opacity-50" onClick={onDesfazer}>mudei de ideia</button>
      </>
    }>
      <div className="mt-10 mb-2"><Rotulo cor="#F5B800">Combinado</Rotulo></div>
      <Titulo linha="Boa" ouro="parada." junto />
      <p className="mt-4 text-[15px] leading-snug" style={{ color: "#D4CDBD" }}>Eu não te chamo mais. Quando você vender de novo, tudo volta sozinho.</p>
      <div className="mt-7"><Caixa>
        <Linha nome="Suas vendas" valor="guardadas" cor="#3DD68C" />
        {v.mercadoria && <Linha nome="Estoque" valor={unidades(v.mercadoria.unidades, v.mercadoria.nome)} />}
        <Linha nome="Sua assinatura" valor="continua ativa" />
      </Caixa></div>
      <p className="mt-5 text-[13.5px]" style={{ color: "#B9B3A6" }}>Parar os avisos não cancela o plano. Isso você faz em Minha Conta.</p>
    </Casca>
  );
}
