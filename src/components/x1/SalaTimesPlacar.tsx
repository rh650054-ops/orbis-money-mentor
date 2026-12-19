/* X1 de times (19/12/2026): placar dos times da Sala — soma de cada time, quem está em cada um,
   vagas, editar o nome do time (dono da sala ou quem está no time) e ENTRAR NESSE TIME
   (quem veio pelo link ou foi chamado sem time). A lista individual continua embaixo, na página. */
import { useState } from "react";
import { Check, Loader2, Pencil, Users } from "lucide-react";
import { toast } from "@/shared/hooks/use-toast";
import { X1Avatar } from "./X1Avatar";
import { fmt, primeiroNome } from "./x1-lib";
import { type Sala, type SalaTime, ordenarTimes, vagasNoTime, timeDaPessoa, entrarSalaTime, renomearTime, aindaEntra } from "./x1-sala-lib";

const GOLD = "#F5B800";
const OK = "#3DD68C";

interface Props { sala: Sala; times: SalaTime[]; uid: string; onMudou: () => void }

export function SalaTimesPlacar({ sala, times, uid, onMudou }: Props) {
  const [agindo, setAgindo] = useState<string | null>(null);
  const [editando, setEditando] = useState<{ id: string; nome: string } | null>(null);
  const aberta = sala.status === "open";
  const meu = timeDaPessoa(times, uid);
  const souDentro = !!meu?.dentro.includes(uid);
  const lotada = times.reduce((n, t) => n + t.dentro.length, 0) >= sala.vagas;
  // pode escolher time: sala aberta, até 18h, ainda não está dentro, e não foi chamado já com um time
  const escolhe = aberta && aindaEntra() && !souDentro && !meu && !lotada;
  const lider = ordenarTimes(times)[0];
  const pessoa = (id: string) => sala.lutadores.find((l) => l.user_id === id);
  const maior = Math.max(1, lider?.total ?? 0);

  const agir = async (chave: string, fn: () => Promise<unknown>, ok: string) => {
    if (agindo) return;
    setAgindo(chave);
    try { await fn(); toast({ title: ok }); setEditando(null); onMudou(); }
    catch (e) { toast({ title: "Não rolou", description: (e as Error).message, variant: "destructive" }); }
    setAgindo(null);
  };

  return (
    <div className="mt-3 space-y-2">
      <p className="text-[10px] font-black tracking-[.16em] px-1" style={{ color: GOLD }}>PLACAR DOS TIMES · SOMA DE QUEM ESTÁ EM CADA UM</p>
      {escolhe && <p className="text-[11.5px] px-1" style={{ color: "#e9e4d8" }}>Escolha um time com vaga pra entrar na briga.</p>}
      {ordenarTimes(times).map((t) => {
        const primeiro = t === lider && t.total > 0;
        const meuTime = meu?.id === t.id;
        const podeRenomear = aberta && (sala.dono === uid || (meuTime && souDentro));
        const vagas = vagasNoTime(t);
        return (
          <div key={t.id} className="rounded-[16px] border px-3 py-2.5" style={{ borderColor: primeiro ? `${GOLD}e6` : meuTime ? `${GOLD}99` : "#22201a", background: primeiro ? "linear-gradient(160deg,#2a1f05,#0e0e10)" : "#0e0e10" }}>
            <div className="flex items-center gap-2">
              <span className="text-[18px] font-black italic w-7" style={{ color: primeiro ? GOLD : "#8a8378" }}>{t.posicao}º</span>
              {editando?.id === t.id ? (
                <form className="flex-1 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); void agir(`nome-${t.id}`, () => renomearTime(t.id, editando.nome), "Nome do time trocado"); }}>
                  <input autoFocus aria-label="Nome do time" value={editando.nome} maxLength={24} onChange={(e) => setEditando({ id: t.id, nome: e.target.value })} className="flex-1 h-9 px-2.5 rounded-[10px] text-[13px] text-white outline-none" style={{ background: "#16151a", border: `1px solid ${GOLD}` }} />
                  <button type="submit" aria-label="Salvar nome" className="w-9 h-9 rounded-[10px] inline-flex items-center justify-center" style={{ background: "#1a1305", border: `1px solid ${GOLD}`, color: GOLD }}>{agindo === `nome-${t.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" strokeWidth={3} />}</button>
                </form>
              ) : (
                <p className="flex-1 min-w-0 text-[14px] font-black truncate">
                  {t.nome}{meuTime && <small className="text-[10px] font-black ml-1.5" style={{ color: GOLD }}>SEU TIME</small>}
                  {podeRenomear && <button type="button" aria-label={`Editar nome do ${t.nome}`} onClick={() => setEditando({ id: t.id, nome: t.nome })} className="inline-flex align-middle ml-1.5" style={{ color: "#8a8378" }}><Pencil className="w-3.5 h-3.5" /></button>}
                </p>
              )}
              <p className="text-[16px] font-black tabular-nums" style={{ color: primeiro ? GOLD : t.total === 0 ? "#8a8378" : "#fff" }}>{fmt(t.total)}</p>
            </div>
            <div className="h-[6px] rounded-[4px] overflow-hidden mt-2" style={{ background: "#1a0a0e" }}>
              <i className="block h-full transition-all duration-700" style={{ width: `${Math.max(2, Math.round((t.total / maior) * 100))}%`, background: primeiro ? "linear-gradient(90deg,#1f8f5c,#3DD68C)" : "linear-gradient(90deg,#B88700,#FFC63A)" }} />
            </div>
            <div className="flex items-center gap-2 mt-2">
              <div className="flex -space-x-2">{t.dentro.map((id) => { const p = pessoa(id); return <X1Avatar key={id} url={p?.avatar ?? null} nome={p?.nome ?? "?"} size={26} cor={id === uid ? GOLD : "#3a3833"} />; })}</div>
              <span className="flex-1 text-[10.5px] truncate" style={{ color: "#8a8378" }}>
                {t.dentro.length === 0 ? "ninguém ainda" : t.dentro.map((id) => (id === uid ? "Você" : primeiroNome(pessoa(id)?.nome))).join(" + ")}
                {t.convidados.length > 0 ? ` · ${t.convidados.length} chamado${t.convidados.length > 1 ? "s" : ""}` : ""}
              </span>
              <span className="text-[10px] font-black tracking-[.1em] inline-flex items-center gap-1" style={{ color: vagas > 0 ? OK : "#8a8378" }}><Users className="w-3 h-3" /> {t.dentro.length}/{t.porTime}</span>
            </div>
            {escolhe && vagas > 0 && (
              <button type="button" disabled={!!agindo} onClick={() => agir(`entrar-${t.id}`, () => entrarSalaTime(sala.id, t.id), `Você tá no ${t.nome} 👊`)} className="x1-btn ouro mt-2" style={{ height: 40, fontSize: 12 }}>
                {agindo === `entrar-${t.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" strokeWidth={3} />} ENTRAR NO {t.nome.toUpperCase()}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
