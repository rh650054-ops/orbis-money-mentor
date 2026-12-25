/* Clan notices for the Home queue (one at a time): the invite, or "the clan missed you". Empty when there is none. */
import { useNavigate } from "react-router-dom";
import { useClaEstado } from "../api/use-cla";
import { useAvisoVisto } from "../api/use-cla-mutations";
import { Brasao } from "./brasao";
import { ConviteCard } from "./convite-card";
import { Cartao, SUAVE } from "./pecas";

export function ClaAvisoHome({ userId }: { userId: string | undefined }) {
  const navigate = useNavigate();
  const { data } = useClaEstado(userId);
  const visto = useAvisoVisto();
  if (!data) return null;
  if (!data.cla) return data.convites[0] ? <ConviteCard convite={data.convites[0]} /> : null;
  if (!data.aviso) return null;
  return (
    <Cartao tom="ouro">
      <div className="flex items-center gap-3"><Brasao brasao={data.cla.brasao} nivel={data.cla.nivel} tamanho={56} /><p className="text-white"><b className="block text-[17px] font-black leading-snug">O clã sentiu sua falta</b><span className="text-[13px]" style={{ color: SUAVE }}>{data.aviso.de} te chamou pra rua</span></p></div>
      <button type="button" className="x1-btn ouro mt-3" style={{ height: 48, fontSize: 14 }} onClick={() => { visto.mutate(); navigate("/daily-goals"); }}>BORA VENDER</button>
      <button type="button" className="w-full h-11 mt-1.5 text-[13px] font-semibold" style={{ color: SUAVE }} onClick={() => visto.mutate()}>hoje não</button>
    </Cartao>
  );
}
