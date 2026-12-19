/* X1 de times (redesign aprovado 19/12/2026): montar os times na hora de abrir o desafio.
   Cada time é um cartão — sigla, nome editável, você e quem foi chamado, vagas com "+".
   Tocar no "+" escolhe pra qual time vai o próximo chamado (a grade de vendedores fica embaixo).
   "+ adicionar time" / "pessoas por time" mudam o tamanho (a sala vai até 8). Só pontos. */
import { Minus, Plus, X } from "lucide-react";
import { X1Avatar } from "./X1Avatar";
import { primeiroNome } from "./x1-lib";
import { combinacaoValida, nomeDoTime, siglaTime, type TimesCfg } from "./x1-sala-lib";

const GOLD = "#F5B800";
const CINZA = "#8a8378";

interface Pessoa { user_id: string; nome: string; avatar_url: string | null }
interface Props {
  cfg: TimesCfg; onChange: (c: TimesCfg) => void;
  eu: { nome: string; avatar: string | null };
  chamados: Pessoa[]; timeDe: Record<string, number>;
  onRemover: (userId: string) => void; onAdicionarTime: () => void; onRemoverTime: (i: number) => void; onPorTime: (n: number) => void;
}

export function SalaTimesConfig({ cfg, onChange, eu, chamados, timeDe, onRemover, onAdicionarTime, onRemoverTime, onPorTime }: Props) {
  const podeMais = combinacaoValida(cfg.n + 1, cfg.porTime);
  return (
    <div className="rounded-[20px] border p-3.5" style={{ background: "#0e0e10", borderColor: "#22201a" }}>
      <p className="text-[10px] font-black tracking-[.16em]" style={{ color: CINZA }}>MONTE OS TIMES · {cfg.porTime} {cfg.porTime === 1 ? "PESSOA" : "PESSOAS"} EM CADA</p>
      <div className="space-y-1.5 mt-2">
        {Array.from({ length: cfg.n }, (_, i) => {
          const meu = cfg.meu === i;
          const ativo = cfg.ativo === i;
          const dele = chamados.filter((c) => timeDe[c.user_id] === i);
          const livres = Math.max(0, cfg.porTime - dele.length - (meu ? 1 : 0));
          return (
            <div key={i} className="rounded-[14px] px-2.5 py-2 flex items-center gap-2" style={{ border: `${ativo ? 1.5 : 1}px solid ${ativo ? GOLD : "#22201a"}`, background: meu ? "#1a1305" : "#121214" }}>
              <div className="w-9 h-9 shrink-0 rounded-[9px] flex items-center justify-center text-[12px] font-black" style={meu ? { background: GOLD, color: "#1a1305" } : { background: "#2a2823", color: "#e9e4d8" }}>{siglaTime(nomeDoTime(cfg, i))}</div>
              <div className="flex-1 min-w-0">
                <input aria-label={`Nome do time ${i + 1}`} value={cfg.nomes[i] ?? ""} maxLength={24} placeholder={i === 0 ? "Ex: São Paulo" : i === 1 ? "Ex: Rio de Janeiro" : `Time ${i + 1}`}
                  onChange={(e) => onChange({ ...cfg, nomes: cfg.nomes.map((x, j) => (j === i ? e.target.value : x)) })}
                  className="w-full h-7 bg-transparent text-[13.5px] font-bold text-white outline-none placeholder:text-[#5a564e]" />
                {meu ? <p className="text-[10px] font-black tracking-[.12em]" style={{ color: GOLD }}>SEU TIME</p>
                  : <button type="button" disabled={dele.length >= cfg.porTime} onClick={() => onChange({ ...cfg, meu: i })} className="text-[10px] font-black tracking-[.12em] disabled:opacity-30" style={{ color: CINZA }}>JOGAR NESSE</button>}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {meu && <X1Avatar url={eu.avatar} nome={eu.nome} size={28} cor={GOLD} />}
                {dele.map((c) => (
                  <button key={c.user_id} type="button" onClick={() => onRemover(c.user_id)} aria-label={`Tirar ${primeiroNome(c.nome)} do time`} className="relative">
                    <X1Avatar url={c.avatar_url} nome={c.nome} size={28} cor="#3a3833" />
                    <X className="w-3 h-3 absolute -top-1 -right-1 rounded-full" style={{ background: "#2a0c11", color: "#ff7d8c" }} />
                  </button>
                ))}
                {Array.from({ length: livres }, (_, k) => (
                  <button key={`l${k}`} type="button" onClick={() => onChange({ ...cfg, ativo: i })} aria-label={`Chamar alguém pro ${nomeDoTime(cfg, i)}`}
                    className="w-7 h-7 rounded-full inline-flex items-center justify-center" style={{ border: `1.5px dashed ${ativo ? GOLD : "#3a3833"}`, color: ativo ? GOLD : CINZA }}><Plus className="w-3.5 h-3.5" /></button>
                ))}
                {cfg.n > 2 && (
                  <button type="button" onClick={() => onRemoverTime(i)} aria-label={`Remover ${nomeDoTime(cfg, i)}`} className="w-6 h-6 ml-0.5 inline-flex items-center justify-center" style={{ color: "#5a564e" }}><X className="w-3.5 h-3.5" /></button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex gap-1.5 mt-2">
        <button type="button" disabled={!podeMais} onClick={onAdicionarTime} className="flex-1 h-9 rounded-[11px] text-[11.5px] font-black disabled:opacity-30" style={{ border: "1px dashed #3a3833", color: "#e9e4d8" }}>+ adicionar time</button>
        <div className="flex-1 h-9 rounded-[11px] inline-flex items-center justify-between px-1.5" style={{ border: "1px dashed #3a3833" }}>
          <button type="button" aria-label="Menos pessoas por time" disabled={cfg.porTime <= 1} onClick={() => onPorTime(cfg.porTime - 1)} className="w-7 h-7 inline-flex items-center justify-center disabled:opacity-30" style={{ color: "#e9e4d8" }}><Minus className="w-3.5 h-3.5" /></button>
          <span className="text-[11.5px] font-black" style={{ color: "#e9e4d8" }}>{cfg.porTime} por time</span>
          <button type="button" aria-label="Mais pessoas por time" disabled={!combinacaoValida(cfg.n, cfg.porTime + 1)} onClick={() => onPorTime(cfg.porTime + 1)} className="w-7 h-7 inline-flex items-center justify-center disabled:opacity-30" style={{ color: "#e9e4d8" }}><Plus className="w-3.5 h-3.5" /></button>
        </div>
      </div>
      <p className="text-[11px] mt-2.5 leading-snug" style={{ color: CINZA }}>Toque no + de um time e escolha o vendedor embaixo. Vaga vazia: quem tiver o link escolhe o time.</p>
      <div className="rounded-[12px] mt-2.5 py-2 text-center" style={{ border: "1px solid #3a2f0c" }}>
        <p className="text-[13.5px] font-black">{Array.from({ length: cfg.n }, (_, i) => siglaTime(nomeDoTime(cfg, i))).map((sg, i) => <span key={i}>{i > 0 && <span style={{ color: GOLD }}> vs </span>}{sg}</span>)}</p>
        <p className="text-[10.5px] mt-0.5" style={{ color: CINZA }}>{cfg.n * cfg.porTime} pessoas · quem somar mais hoje vence · fecha 23:59</p>
      </div>
    </div>
  );
}
