/* End of the free days for a new account. Never sold: one extra day, once (the server decides). Sold: what
   is kept goes above the plans. */
import { useState } from "react";
import { avisar } from "@/shared/lib/avisar";
import { useDiaExtra } from "../api/use-comeco";
import { reais } from "../lib/dias";
import { usePlanoSalvo } from "../lib/use-plano-salvo";
import type { ResumoComeco } from "../types";
import { Fantasma } from "./casca";
import { Caixa, COR, Linha, Passador, Rotulo } from "./pecas";

export function DiaExtra({ userId, onPlanos, onLiberado }: { userId: string; onPlanos: () => void; onLiberado: () => void }) {
  const plano = usePlanoSalvo(userId);
  const [escolhida, setEscolhida] = useState<number | null>(null);
  const hora = escolhida ?? plano.data?.horaInicio ?? 9;
  const extra = useDiaExtra();
  return (
    <div className="text-center">
      <Rotulo cor={COR.ouro}>Seu teste acabou</Rotulo>
      <p className="font-display text-[24px] font-extrabold leading-[1.25] mt-2">Mas você ainda não vendeu com a VANT.</p>
      <p className="text-[15px] mt-3" style={{ color: COR.sub }}>Não faz sentido pagar sem ter usado na rua. Amanhã é por nossa conta.</p>
      <div className="my-5"><Caixa ouro>
        <p className="text-[14px] text-center" style={{ color: COR.sub }}>1 dia grátis, valendo ranking</p>
        <p className="orbis-num text-[28px] font-black text-center" style={{ color: COR.ouro }}>Amanhã, {hora}h</p>
        <Passador compacto nome="hora" valor={hora} mostrar={(h) => `${h}h`} min={5} max={22} onMudar={setEscolhida} />
      </Caixa></div>
      <button type="button" className="orbis-cta w-full disabled:opacity-60" disabled={extra.isPending}
        onClick={() => extra.mutate(hora, { onSuccess: onLiberado, onError: (e) => avisar.usuario("Não consegui liberar seu dia. Tenta de novo.", e, "começo: dia extra") })}>QUERO MEU DIA GRÁTIS</button>
      <Fantasma onClick={onPlanos}>ver os planos</Fantasma>
    </div>
  );
}

export function VendasGuardadas({ resumo }: { resumo: ResumoComeco }) {
  return (
    <div className="mb-5">
      <p className="font-display text-[22px] font-extrabold leading-[1.25] text-center mb-3">Suas vendas estão guardadas.</p>
      <Caixa>
        <Linha nome="Vendeu no teste" valor={reais(resumo.vendido)} cor={COR.ouro} />
        <Linha nome="Sobrou no bolso" valor={reais(resumo.vendido - resumo.gasto)} cor={resumo.gasto > resumo.vendido ? COR.ruim : COR.ok} />
        {resumo.lugar != null && <Linha nome="Seu lugar no ranking" valor={`${resumo.lugar}º`} />}
      </Caixa>
    </div>
  );
}
