/* "Leo te chamou pro clã X": in the Home notice queue and on /cla. Says what the others will see before the yes. */
import { useNavigate } from "react-router-dom";
import { useResponderConvite } from "../api/use-cla-mutations";
import type { Convite } from "../types";
import { Brasao } from "./brasao";
import { Cartao, OURO, Rotulo, SUAVE } from "./pecas";

/** In a clan of 2 the total minus mine is the other's: say it before they join. */
export const avisoPrivacidade = (membros: number) => membros <= 1
  ? "O clã vê quanto você vendeu hoje. Com só 2 pessoas, o total da semana também mostra."
  : "O clã vê quanto você vendeu hoje. Dos outros dias, vê só se você saiu, sem o valor.";

export function ConviteCard({ convite }: { convite: Convite }) {
  const navigate = useNavigate();
  const responder = useResponderConvite();
  const aceitar = () => responder.mutate({ id: convite.id, aceita: true }, { onSuccess: () => navigate("/cla") });
  return (
    <Cartao tom="ouro">
      <div className="flex items-center gap-3.5">
        <Brasao brasao={convite.brasao} nivel={convite.nivel} tamanho={74} nome={convite.nome} />
        <div className="flex-1 min-w-0">
          <Rotulo cor={OURO}>Você foi chamado</Rotulo>
          <p className="text-[18px] font-black leading-snug mt-1 text-white">{convite.por} te chamou pro clã {convite.nome}</p>
          <p className="text-[12.5px] mt-1" style={{ color: SUAVE }}>{convite.membros === 1 ? "1 pessoa" : `${convite.membros} pessoas`} · {avisoPrivacidade(convite.membros)}</p>
        </div>
      </div>
      <button type="button" disabled={responder.isPending} onClick={aceitar} className="x1-btn ouro mt-3.5" style={{ height: 48, fontSize: 14 }}>ENTRAR NO CLÃ</button>
      <button type="button" disabled={responder.isPending} onClick={() => responder.mutate({ id: convite.id, aceita: false })} className="w-full h-11 mt-1.5 text-[13px] font-semibold" style={{ color: SUAVE }}>agora não</button>
    </Cartao>
  );
}
