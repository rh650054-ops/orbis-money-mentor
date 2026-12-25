import { Check } from "lucide-react";
import { reais } from "../lib/dias";
import { Casca, Fantasma, Titulo } from "./casca";

interface Props { quando: string; diaria: number; horas: number; valorHora: number; testeAte: string; temAviso: boolean; onPronto: () => void; onTreino: () => void }

export function Combinado({ quando, diaria, horas, valorHora, testeAte, temAviso, onPronto, onTreino }: Props) {
  const linhas: [string, string, boolean][] = [
    ["Meta do dia", reais(diaria), true],
    ["Seu dia", `${horas} blocos de 1h`, false],
    ["Sua hora vale", reais(valorHora), false],
    ["Teste grátis até", `${testeAte}, 23:59`, false],
  ];
  return (
    <Casca rodape={
      <>
        <button type="button" className="orbis-cta w-full" onClick={onPronto}>COMBINADO</button>
        <Fantasma onClick={onTreino}>conhecer o Foco em 1 minuto</Fantasma>
      </>
    }>
      <div className="mx-auto mt-6 mb-6 w-20 h-20 rounded-full flex items-center justify-center"
        style={{ background: "rgba(61,214,140,.10)", border: "1px solid rgba(61,214,140,.4)" }}>
        <Check size={38} color="#3DD68C" strokeWidth={2.8} />
      </div>
      <Titulo linha="Combinado." ouro={quando} />
      <dl className="mt-6 rounded-[18px] px-4 py-1.5 text-left" style={{ background: "#101010", border: "1px solid rgba(255,255,255,.12)" }}>
        {linhas.map(([rotulo, valor, ouro]) => (
          <div key={rotulo} className="flex items-center py-3">
            <dt className="flex-1 text-[14px]" style={{ color: "#B9B3A6" }}>{rotulo}</dt>
            <dd className="orbis-num text-[17px] font-extrabold" style={ouro ? { color: "#F5B800" } : undefined}>{valor}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 text-[14px] leading-relaxed" style={{ color: "#B9B3A6" }}>
        {temAviso ? <>No dia é só tocar no aviso.<br />O Foco abre pronto.</> : <>No dia, abre a VANT.<br />O combinado aparece primeiro.</>}
      </p>
    </Casca>
  );
}
