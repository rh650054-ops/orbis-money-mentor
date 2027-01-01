/* Explains the notice first; the phone's own question only shows after "PODE ME CHAMAR". */
import { useState } from "react";
import { Bell } from "lucide-react";
import { avisar } from "@/shared/lib/avisar";
import type { RespostaAviso } from "../lib/aviso";
import type { Aviso } from "../lib/dias";
import { Casca, Fantasma, Medalha, Previa, Titulo } from "./casca";

export function PedirAviso({ quando, aviso, nota, pedir: pedirNoCelular, onResposta }: { quando: string; aviso: Aviso; /** one line under the example */ nota?: string; pedir: () => Promise<RespostaAviso>; onResposta: (r: RespostaAviso) => void }) {
  const [pedindo, setPedindo] = useState(false);
  const pedir = async () => {
    setPedindo(true);
    try { onResposta(await pedirNoCelular()); }
    catch (e) { avisar.silencioso("começo: pedir aviso", e); onResposta("sem-suporte"); }
  };
  return (
    <Casca rodape={
      <>
        <button type="button" className="orbis-cta w-full disabled:opacity-60" disabled={pedindo} onClick={() => void pedir()}>PODE ME CHAMAR</button>
        <Fantasma onClick={() => onResposta("negado")}>agora não</Fantasma>
      </>
    }>
      <div className="mt-4 mb-6"><Medalha><Bell size={46} className="vant-sino" /></Medalha></div>
      <Titulo linha="Quer que eu te chame" ouro={`${quando}?`} />
      <p className="mt-5 text-[14px]" style={{ color: "#B9B3A6" }}>Chega assim no seu celular:</p>
      <Previa titulo={aviso.titulo} corpo={aviso.corpo} />
      {nota && <p className="mt-5 text-[13.5px]" style={{ color: "#A39D90" }}>{nota}</p>}
    </Casca>
  );
}
