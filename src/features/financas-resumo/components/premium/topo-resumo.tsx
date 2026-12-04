/* Resumo · header: time-of-day greeting with the first name and the profile photo.
   Same greeting and first-name rules as the Início header (HeaderV9). */
import { saudacao, primeiroNome } from "../../lib/saudacao";
import { COR } from "../pecas";

export function TopoResumo({ nome, foto, direita, agora }: { nome?: string | null; foto?: string | null; direita?: React.ReactNode; agora?: Date }) {
  const primeiro = primeiroNome(nome);
  const inicial = (primeiro || "V").charAt(0).toUpperCase();
  return (
    <header className="flex items-center gap-3">
      {foto
        ? <img src={foto} alt="" className="w-11 h-11 rounded-full object-cover shrink-0" style={{ border: "1.5px solid rgba(245,184,0,.55)" }} />
        : <span aria-hidden className="w-11 h-11 rounded-full shrink-0 flex items-center justify-center text-[17px] font-black"
            style={{ background: "#1a1305", border: "1.5px solid rgba(245,184,0,.55)", color: COR.ouro }}>{inicial}</span>}
      <div className="flex-1 min-w-0">
        <h1 className="text-[20px] font-black leading-tight truncate" style={{ color: COR.texto }}>
          Olá{primeiro ? `, ${primeiro}` : ""}
        </h1>
        <p className="text-[13px] font-semibold mt-0.5" style={{ color: COR.sub }}>{saudacao(agora)}!</p>
      </div>
      {direita}
    </header>
  );
}
