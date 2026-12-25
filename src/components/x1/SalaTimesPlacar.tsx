/* X1 de times (redesign aprovado 19/12/2026): placar "versus" da Sala de times — os times lado a lado
   (sigla, nome editável, soma, quem está e vagas), uma barra única com o peso de cada time, a frase de
   quem lidera, o aviso de time sem ninguém e ENTRAR no time (quem veio pelo link ou foi chamado sem time).
   Posição só aparece quando alguém vendeu. Regras do banco: x1_sala_times / x1_sala_entrar_time. */
import { useState } from "react";
import { Check, Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "@/shared/hooks/use-toast";
import { X1Avatar } from "./X1Avatar";
import { fmt, primeiroNome, horasAteMeiaNoite } from "./x1-lib";
import { type Sala, type SalaTime, ordenarTimes, vagasNoTime, timeDaPessoa, siglaTime, entrarSalaTime, renomearTime, aindaEntra } from "./x1-sala-lib";

const GOLD = "#F5B800";
const CINZA = "#8a8378";
const COR_BARRA = [GOLD, "#cfcfcf", "#8a8378", "#4a4740"];

interface Props { sala: Sala; times: SalaTime[]; uid: string; onMudou: () => void; onChamar?: () => void }

export function SalaTimesPlacar({ sala, times, uid, onMudou, onChamar }: Props) {
  const [agindo, setAgindo] = useState<string | null>(null);
  const [editando, setEditando] = useState<{ id: string; nome: string } | null>(null);
  const aberta = sala.status === "open";
  const meu = timeDaPessoa(times, uid);
  const souDentro = !!meu?.dentro.includes(uid);
  const lotada = times.reduce((n, t) => n + t.dentro.length, 0) >= sala.vagas;
  const escolhe = aberta && aindaEntra() && !souDentro && !meu && !lotada;
  const placar = ordenarTimes(times);
  const alguemVendeu = placar.some((t) => t.total > 0);
  const soma = times.reduce((n, t) => n + t.total, 0);
  const pessoa = (id: string) => sala.lutadores.find((l) => l.user_id === id);
  const nomeDe = (id: string) => (id === uid ? "Você" : primeiroNome(pessoa(id)?.nome));
  const vazios = times.filter((t) => t.dentro.length === 0);

  const frase = (() => {
    const [a, b] = placar;
    if (!alguemVendeu || !a) return "Ninguém vendeu ainda. A primeira venda no DEFCON abre o placar.";
    if (sala.status === "finished") return `${a.nome} venceu com ${fmt(a.total)}.`;
    return `${a.nome} ${b && b.total === a.total ? "empata na frente" : `lidera${b ? ` por ${fmt(a.total - b.total)}` : ""}`}.`;
  })();

  const agir = async (chave: string, fn: () => Promise<unknown>, ok: string) => {
    if (agindo) return;
    setAgindo(chave);
    try { await fn(); toast({ title: ok }); setEditando(null); onMudou(); }
    catch (e) { toast({ title: "Não rolou", description: (e as Error).message, variant: "destructive" }); }
    setAgindo(null);
  };

  return (
    <div className="mt-3">
      <div className={`grid gap-1.5 items-end ${times.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {times.map((t) => {
          const meuTime = meu?.id === t.id;
          const lider = alguemVendeu && placar[0]?.id === t.id;
          const podeRenomear = aberta && (sala.dono === uid || (meuTime && souDentro));
          const vagas = vagasNoTime(t);
          const sigla = siglaTime(t.nome);
          return (
            <div key={t.id} className="rounded-[16px] border px-2 py-2.5 text-center min-w-0" style={{ borderColor: meuTime ? GOLD : lider ? `${GOLD}80` : "#22201a", borderWidth: meuTime ? 1.5 : 1, background: meuTime ? "#1a1305" : "#0e0e10" }}>
              <p className="text-[10px] font-black tracking-[.14em]" style={{ color: meuTime ? GOLD : CINZA }}>{meuTime ? "SEU TIME" : alguemVendeu ? `${t.posicao}º` : " "}</p>
              <div className="w-10 h-10 rounded-[11px] mx-auto mt-1.5 flex items-center justify-center text-[13px] font-black" style={meuTime || lider ? { background: GOLD, color: "#1a1305" } : { background: "#2a2823", color: "#e9e4d8" }}>{sigla}</div>
              {editando?.id === t.id ? (
                <form className="flex gap-1 mt-1.5" onSubmit={(e) => { e.preventDefault(); void agir(`nome-${t.id}`, () => renomearTime(t.id, editando.nome), "Nome do time trocado"); }}>
                  <input autoFocus aria-label="Nome do time" value={editando.nome} maxLength={24} onChange={(e) => setEditando({ id: t.id, nome: e.target.value })} className="min-w-0 flex-1 h-8 px-2 rounded-[8px] text-[12px] text-white outline-none" style={{ background: "#16151a", border: `1px solid ${GOLD}` }} />
                  <button type="submit" aria-label="Salvar nome" className="w-8 h-8 shrink-0 rounded-[8px] inline-flex items-center justify-center" style={{ background: "#1a1305", border: `1px solid ${GOLD}`, color: GOLD }}>{agindo === `nome-${t.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" strokeWidth={3} />}</button>
                </form>
              ) : (
                <p className="text-[12px] font-bold mt-1.5 truncate">
                  {t.nome}
                  {podeRenomear && <button type="button" aria-label={`Editar nome do ${t.nome}`} onClick={() => setEditando({ id: t.id, nome: t.nome })} className="inline-flex align-middle ml-1" style={{ color: CINZA }}><Pencil className="w-3 h-3" /></button>}
                </p>
              )}
              <p className="text-[19px] font-black tabular-nums mt-0.5" style={{ color: meuTime || lider ? GOLD : t.total === 0 ? CINZA : "#fff" }}>{fmt(t.total)}</p>
              <div className="flex justify-center gap-1 mt-1.5 flex-wrap">
                {t.dentro.map((id) => { const p = pessoa(id); return <X1Avatar key={id} url={p?.avatar ?? null} nome={p?.nome ?? "?"} size={26} cor={id === uid ? GOLD : "#3a3833"} />; })}
                {Array.from({ length: vagas }, (_, i) => (
                  <button key={`v${i}`} type="button" aria-label={`Vaga no ${t.nome}`} disabled={!onChamar || !souDentro || !aberta} onClick={onChamar}
                    className="w-[26px] h-[26px] rounded-full inline-flex items-center justify-center" style={{ border: "1.5px dashed #3a3833", color: CINZA }}><Plus className="w-3 h-3" /></button>
                ))}
              </div>
              {escolhe && vagas > 0 && (
                <button type="button" disabled={!!agindo} onClick={() => agir(`entrar-${t.id}`, () => entrarSalaTime(sala.id, t.id), `Você tá no ${t.nome} 👊`)}
                  className="w-full h-8 mt-2 rounded-[9px] inline-flex items-center justify-center gap-1 text-[11px] font-black" style={{ background: GOLD, color: "#1a1305" }}>
                  {agindo === `entrar-${t.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" strokeWidth={3} />} ENTRAR
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="h-2 rounded-[6px] overflow-hidden flex mt-3" style={{ background: "#1a1917" }} aria-hidden="true">
        {soma > 0 && placar.map((t, i) => <i key={t.id} className="block h-full transition-all duration-700" style={{ flex: Math.max(t.total, 0), background: meu?.id === t.id ? GOLD : COR_BARRA[Math.min(i + 1, 3)] }} />)}
      </div>

      <p className="text-center text-[12.5px] mt-2.5" style={{ color: "#e9e4d8" }}>
        <b style={{ color: GOLD }}>{frase}</b>{aberta ? ` Faltam ${horasAteMeiaNoite()}h.` : ""}
      </p>
      {escolhe && <p className="text-center text-[11.5px] mt-1" style={{ color: "#e9e4d8" }}>Escolha um time com vaga e toque em ENTRAR.</p>}

      {aberta && vazios.length > 0 && (
        <div className="rounded-[12px] border px-3 py-2 mt-2.5" style={{ borderColor: "#F2465A66", background: "#2a0c11" }}>
          <p className="text-[12px] font-bold" style={{ color: "#ff7d8c" }}>
            {vazios.map((t) => t.nome).join(" e ")} ainda {vazios.length === 1 ? "não tem" : "não têm"} ninguém
          </p>
          <p className="text-[11px] mt-0.5" style={{ color: CINZA }}>
            {(() => { const ch = vazios.flatMap((t) => t.convidados); return ch.length > 0 ? `${ch.map(nomeDe).join(", ")} ${ch.length === 1 ? "foi chamado e ainda não entrou" : "foram chamados e ainda não entraram"}.` : "Manda o link: quem entrar escolhe o time."; })()}
            {" "}Sem 2 times com gente, o desafio é cancelado à meia-noite.
          </p>
        </div>
      )}
    </div>
  );
}
