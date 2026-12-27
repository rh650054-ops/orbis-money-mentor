/* First card of Início until the marked day: the deal is waiting there, with or without the notice.
   Whoever has not marked yet gets the question here. */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { AlarmClock } from "lucide-react";
import { avisar } from "@/shared/lib/avisar";
import { salvarHoraInicio } from "@/shared/onboarding/plano";
import { useComeco, useResponderQuando } from "../api/use-comeco";
import { guardarTextos } from "../lib/aviso-do-app";
import { diaDeVenda, diasAte, diasPraVender, reais } from "../lib/dias";
import { useAvisos } from "../lib/use-avisos";
import { Fantasma } from "./casca";
import { DiaEHora } from "./dia-e-hora";

export function ComecoCard({ userId, diaria, vendidoHoje }: { userId: string; diaria: number; vendidoHoje: number }) {
  const navigate = useNavigate();
  const { data: estado } = useComeco(userId);
  const marcar = useResponderQuando(userId);
  const avisos = useAvisos(userId, estado, diaria);
  const [mudando, setMudando] = useState(false);
  const c = estado?.combinado;
  const comAviso = !!c?.tem_aviso;

  // the words on this phone follow the deal (new day, new hour, new goal)
  useEffect(() => { if (c && comAviso && diaria > 0) void guardarTextos(avisos.textos()); }, [c, comAviso, diaria]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!estado?.hoje || vendidoHoje > 0) return null;
  const hoje = estado.hoje;
  if (c ? c.dia < hoje : !estado.pode_marcar) return null;
  const ehHoje = c?.dia === hoje;
  const d = c ? diaDeVenda(hoje, c.dia) : null;
  // a day already marked moves inside the free days it has; the first one goes up to the sign-up limit
  const dias = c ? diasAte(hoje, estado.fim ?? c.dia) : diasPraVender(hoje, estado.cadastro ?? hoje);
  if (!c && dias.length === 0) return null;
  const podePedir = !!c && !ehHoje && avisos.pode;
  const pedir = async () => {
    try { await avisos.pedir(); }
    catch (e) { avisar.usuario("Não consegui ligar o aviso. Tenta de novo.", e, "começo: ligar o aviso"); }
  };

  if (mudando) {
    // full screen, out of the animated notice row that would trap a fixed element
    return createPortal(<DiaEHora dias={dias} cadastro={estado.cadastro ?? estado.hoje} fimMarcado={c ? estado.fim ?? undefined : undefined} diaria={diaria}
      data={c && dias.some((x) => x.data === c.dia) ? c.dia : null} hora={c?.hora ?? null} salvando={marcar.isPending}
      onAgora={() => navigate("/defcon?primeiro=1")} onDepois={() => setMudando(false)} textoDepois={c ? "deixar como está" : "agora não"}
      onMarcar={(dia, hora) => marcar.mutate({ tipo: "dia", dia, hora }, {
        onSuccess: () => { void salvarHoraInicio(userId, hora); setMudando(false); },
        onError: (e) => avisar.usuario("Não consegui mudar o dia. Tenta de novo.", e, "começo: mudar o dia"),
      })} />, document.body);
  }
  return (
    <div className="orbis-card-in rounded-[18px] border p-4" style={{ background: "linear-gradient(160deg,#1C1608 0%,#111 60%)", borderColor: "rgba(245,184,0,.45)" }}>
      <div className="flex items-center gap-3">
        <span className="flex-none w-11 h-11 rounded-[13px] flex items-center justify-center" style={{ background: "rgba(245,184,0,.14)", border: "1px solid rgba(245,184,0,.4)", color: "#F5B800" }}>
          <AlarmClock size={21} strokeWidth={2.4} />
        </span>
        <div>
          <p className="font-display text-[16px] font-extrabold leading-tight">{!c || !d ? "Que dia você vai vender?" : ehHoje ? "Hoje é o dia que você marcou." : `Combinado: ${d.quando === "amanhã" ? "amanhã" : d.semana} às ${c.hora}h.`}</p>
          <p className="text-[13.5px] mt-1" style={{ color: "#B9B3A6" }}>{c ? <>{ehHoje ? `Você começa às ${c.hora}h. ` : ""}Meta de {reais(diaria)}.</> : "Seus 3 dias grátis contam a partir dele."}</p>
        </div>
      </div>
      {!c ? <button type="button" onClick={() => setMudando(true)} className="orbis-cta w-full mt-4" style={{ height: 50 }}>MARCAR MEU DIA</button>
        : ehHoje ? <button type="button" onClick={() => navigate("/defcon?primeiro=1")} className="orbis-cta w-full mt-4" style={{ height: 50 }}>COMEÇAR AGORA</button>
        : podePedir ? <button type="button" onClick={() => void pedir()} className="orbis-cta w-full mt-4" style={{ height: 50 }}>ME CHAMA NA HORA</button>
        : <button type="button" onClick={() => navigate("/defcon?treino=1&primeiro=1")} className="orbis-cta w-full mt-4" style={{ height: 50 }}>CONHECER O FOCO</button>}
      {c && dias.length > 0 && <Fantasma onClick={() => setMudando(true)}>mudar o dia</Fantasma>}
    </div>
  );
}
