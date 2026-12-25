/* Explains the notice first; the phone's own question only shows after "PODE ME CHAMAR". */
import { useState } from "react";
import { Bell } from "lucide-react";
import { avisar } from "@/shared/lib/avisar";
import { pedirAviso, type RespostaAviso } from "../lib/aviso";
import type { Aviso } from "../lib/dias";
import { Casca, Fantasma, Previa, Titulo } from "./casca";

export function PedirAviso({ quando, aviso, pedir: pedirNoCelular = pedirAviso, onResposta }: { quando: string; aviso: Aviso; pedir?: () => Promise<RespostaAviso>; onResposta: (r: RespostaAviso) => void }) {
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
      <div className="mx-auto mt-6 mb-6 w-20 h-20 rounded-full flex items-center justify-center"
        style={{ background: "rgba(245,184,0,.10)", border: "1px solid rgba(245,184,0,.4)" }}>
        <Bell size={36} color="#F5B800" />
      </div>
      <Titulo linha="Quer que eu te chame" ouro={`${quando}?`} />
      <p className="mt-5 text-[14px]" style={{ color: "#B9B3A6" }}>Chega assim no seu celular:</p>
      <Previa titulo={aviso.titulo} corpo={aviso.corpo} />
    </Casca>
  );
}
