/* /cla/foco ("Foco da semana", 25/12: was "pacto") — each one picks the days; a day enters when more than half picks it. */
import { useEffect, useState } from "react";
import { Check, Moon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { useClaPainel } from "../api/use-cla";
import { useVotar } from "../api/use-cla-mutations";
import { Brasao } from "../components/brasao";
import { Carregando, Cartao, Falhou, OURO, Rotulo, SUAVE, Tela } from "../components/pecas";
import { DIAS, diasTexto, segundaDe, semanaDoFoco, semanaTexto, somaDias } from "../lib/semana";

export default function FocoSemanaPage() {
  const navigate = useNavigate();
  const hoje = getBrazilDate();
  const [semana, setSemana] = useState(() => semanaDoFoco(hoje));
  const painel = useClaPainel(true, semana);
  const votar = useVotar();
  const meus = painel.data?.membros.find((m) => m.eu)?.votou;
  const [dias, setDias] = useState<number[]>([]);
  useEffect(() => { setDias(meus ?? []); }, [semana, JSON.stringify(meus)]); // eslint-disable-line react-hooks/exhaustive-deps
  if (painel.isError) return <Falhou onTentar={() => void painel.refetch()} />;
  if (!painel.data) return <Carregando />;

  const { cla, membros, dias: placar } = painel.data;
  const precisa = Math.floor(membros.length / 2) + 1;
  const linhas = placar.map((d, i) => {
    const n = i + 1, fechado = d.dia <= hoje, eu = dias.includes(n), antes = !!meus?.includes(n);
    const votos = fechado ? d.votos : d.votos - (antes ? 1 : 0) + (eu ? 1 : 0);
    return { ...d, n, fechado, eu, votos, entra: fechado ? d.no_pacto : membros.length >= 2 && votos * 2 > membros.length };
  });
  const combinados = linhas.filter((l) => l.entra);
  const mudou = JSON.stringify([...dias].sort()) !== JSON.stringify([...(meus ?? [])].sort()) || !meus;
  const atual = segundaDe(hoje), sozinho = membros.length < 2, faltam = membros.filter((m) => !m.votou);
  return (
    <Tela titulo="Foco da semana" voltar="/cla"
      rodape={<button type="button" className="x1-btn ouro" disabled={votar.isPending || !mudou || (!meus && !dias.length)} onClick={() => votar.mutate({ semana, dias }, { onSuccess: () => navigate("/cla") })}><Check className="w-5 h-5" />{!mudou ? "DIAS CONFIRMADOS" : dias.length ? `CONFIRMAR ${dias.length === 1 ? "MEU DIA" : `MEUS ${dias.length} DIAS`}` : meus ? "TIRAR MEUS DIAS" : "ESCOLHA SEUS DIAS"}</button>}>
      <div className="flex gap-1 p-1 rounded-[13px]" style={{ background: "#16151a" }} role="group" aria-label="Semana">
        {[atual, somaDias(atual, 7)].map((s, i) => <button key={s} type="button" aria-pressed={semana === s} onClick={() => setSemana(s)} className="flex-1 h-11 rounded-[10px] text-[13.5px] font-extrabold" style={semana === s ? { background: OURO, color: "#1a1305" } : { color: SUAVE }}>{i ? "Próxima" : "Esta"} · {semanaTexto(s)}</button>)}
      </div>
      <div className="flex items-center gap-3">
        <Brasao brasao={cla.brasao} nivel={cla.nivel} tamanho={54} />
        <div><p className="text-[20px] font-black leading-tight">Quais dias o clã sai?</p><p className="text-[13px]" style={{ color: SUAVE }}>{membros.length < 2 ? "Escolha os seus. Valem quando entrar mais 1 pessoa" : `Dia com ${precisa} votos entra no foco`}</p></div>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {linhas.map((d) => (
          <button key={d.dia} type="button" disabled={d.fechado} aria-pressed={d.eu} aria-label={`${DIAS[d.n - 1]}, ${d.votos} ${d.votos === 1 ? "voto" : "votos"}${d.entra ? ", no foco da semana" : ""}`}
            onClick={() => setDias((v) => (v.includes(d.n) ? v.filter((x) => x !== d.n) : [...v, d.n].sort()))}
            className="rounded-[13px] border py-2.5 grid justify-items-center gap-1 min-h-[104px] active:scale-95 transition-transform disabled:active:scale-100"
            style={{ ...(d.entra ? { background: "linear-gradient(180deg,#3a2b05,#1a1305)", borderColor: OURO, color: OURO } : { background: "#16151a", borderColor: "#2a2823", color: "#8f887c" }), ...(sozinho && d.eu && !d.fechado ? { borderColor: OURO } : {}), opacity: d.fechado ? 0.55 : 1 }}>
            <b className="text-[12px]">{DIAS[d.n - 1]}</b>
            {d.fechado && !d.entra ? <Moon className="w-[18px] h-[18px] my-1" /> : <span className="text-[20px] leading-none font-black" style={{ color: d.entra ? OURO : "#e9e4d8" }}>{d.votos}</span>}
            <span className="text-[11px]">{d.fechado ? (d.entra ? "valeu" : "passou") : d.votos === 1 ? "voto" : "votos"}</span>
            {!d.fechado && <span className="w-[18px] h-[18px] rounded-full grid place-items-center" style={d.eu ? { background: OURO, color: "#1a1305" } : { border: "1.5px dashed #5a564e" }}>{d.eu && <Check className="w-3 h-3" strokeWidth={3.4} />}</span>}
          </button>
        ))}
      </div>
      <Cartao tom="ouro" className="text-center">
        <Rotulo cor={OURO}>{sozinho ? "Seus dias" : "Combinado do clã"}</Rotulo>
        <p className="text-[24px] font-black tracking-tight my-1">{diasTexto(sozinho ? dias : combinados.map((l) => l.n)) || (linhas.every((l) => l.fechado) ? "Essa semana já passou" : "Nenhum dia ainda")}</p>
        <p className="text-[13px]" style={{ color: SUAVE }}>Faltou num dia? Um dia extra até sexta repõe.</p>
      </Cartao>
      {!sozinho && <p className="text-center text-[13.5px]" style={{ color: SUAVE }}>{faltam.length ? <>Falta escolher: <b className="text-white">{faltam.map((m) => (m.eu ? "você" : m.nome)).join(", ")}</b></> : "Todo mundo já escolheu"}</p>}
    </Tela>
  );
}
