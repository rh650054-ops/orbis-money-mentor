/* Name + crest builder: used to create the clan and, by the captain, to change it. */
import { useState } from "react";
import { Dices } from "lucide-react";
import { CAMPOS, CORES, FORMAS } from "../lib/brasao-arte";
import { desenharEmblema, LISTA_CAMPOS, LISTA_CORES, SIMBOLOS, sortearBrasao } from "../lib/brasao";
import type { Brasao as TBrasao } from "../types";
import { Brasao, Emblema } from "./brasao";
import { Cartao, OURO, SUAVE } from "./pecas";

const ABAS = [["emblema", "Emblema"], ["cores", "Cores"], ["moldura", "Moldura"]] as const;

function Opcao({ ativa, rotulo, onClick, className = "", children }: { ativa: boolean; rotulo: string; onClick: () => void; className?: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={ativa} aria-label={rotulo}
      className={`rounded-xl border grid place-items-center min-h-[52px] text-[12.5px] font-bold gap-1 active:scale-95 transition-transform ${className}`}
      style={ativa ? { background: "#1a1305", borderColor: OURO, color: OURO } : { background: "#16151a", borderColor: "#2a2823", color: SUAVE }}>{children}</button>
  );
}

export function EditorBrasao({ nome, onNome, brasao, onBrasao, nivel }: { nome: string; onNome: (v: string) => void; brasao: TBrasao; onBrasao: (b: TBrasao) => void; nivel?: number }) {
  const [aba, setAba] = useState<(typeof ABAS)[number][0]>("emblema");
  const muda = (p: Partial<TBrasao>) => onBrasao({ ...brasao, ...p });
  return (
    <>
      <div className="relative h-[248px] rounded-3xl overflow-hidden grid place-items-center" style={{ border: "1.5px solid rgba(245,184,0,.45)", background: "radial-gradient(70% 70% at 50% 42%,rgba(245,184,0,.28),#0b0b0d 75%)" }}>
        <span key={JSON.stringify(brasao)} className="x1-slam mb-8"><Brasao brasao={brasao} tamanho={156} nivel={nivel} /></span>
        <button type="button" onClick={() => onBrasao(sortearBrasao())} className="absolute right-2 top-2 w-[62px] h-14 rounded-xl grid place-items-center text-[12px] font-extrabold"
          style={{ background: "rgba(0,0,0,.6)", border: "1px solid rgba(245,184,0,.45)", color: OURO }}><Dices className="w-5 h-5" />Sortear</button>
        <p className="absolute inset-x-3 bottom-3 text-center text-[20px] font-black truncate">{nome.trim() || "Nome do clã"}</p>
      </div>
      <Cartao>
        <label htmlFor="cla-nome" className="text-[11px] font-black tracking-[.13em]" style={{ color: SUAVE }}>NOME DO CLÃ</label>
        <input id="cla-nome" value={nome} onChange={(e) => onNome(e.target.value)} maxLength={18} autoComplete="off" placeholder="Ex: Águias do Farol"
          className="w-full h-[46px] mt-1.5 px-3 rounded-[13px] text-[16px] font-bold text-white outline-none focus:ring-2 focus:ring-[#F5B800]/50" style={{ background: "#16151a", border: "1px solid #2a2823" }} />
      </Cartao>
      <div className="flex gap-1 p-1 rounded-[13px]" style={{ background: "#16151a" }} role="group" aria-label="Montar o brasão">
        {ABAS.map(([id, t]) => (
          <button key={id} type="button" aria-pressed={aba === id} onClick={() => setAba(id)} className="flex-1 h-11 rounded-[10px] text-[14px] font-extrabold"
            style={aba === id ? { background: OURO, color: "#1a1305" } : { color: SUAVE }}>{t}</button>
        ))}
      </div>
      <Cartao style={{ padding: 10 }}>
        {aba === "emblema" && (
          <div className="grid grid-cols-6 gap-1.5">
            {SIMBOLOS.map((s) => <Opcao key={s} ativa={brasao.simb === s} rotulo={desenharEmblema(s).nome} onClick={() => muda({ simb: s })}><Emblema simb={s} tamanho={36} /></Opcao>)}
          </div>
        )}
        {aba === "cores" && (
          <>
            <div className="grid grid-cols-5 gap-1.5">
              {LISTA_CORES.map((c) => <Opcao key={c} ativa={brasao.cor === c} rotulo={`Cor ${c}`} onClick={() => muda({ cor: c })}><i className="w-[34px] h-[34px] rounded-[10px]" style={{ border: "2px solid #17120C", background: `linear-gradient(90deg,${CORES[c]![0]} 50%,${CORES[c]![1]} 50%)` }} /></Opcao>)}
            </div>
            <div className="grid grid-cols-3 gap-1.5 mt-3">
              {LISTA_CAMPOS.map((c) => <Opcao key={c} ativa={brasao.campo === c} rotulo={CAMPOS[c]!} className="py-2" onClick={() => muda({ campo: c })}><Brasao brasao={{ ...brasao, campo: c }} tamanho={48} />{CAMPOS[c]}</Opcao>)}
            </div>
          </>
        )}
        {aba === "moldura" && (
          <div className="grid grid-cols-2 gap-1.5">
            {FORMAS.map(([n], i) => <Opcao key={n} ativa={brasao.forma === i} rotulo={n} className="py-2.5" onClick={() => muda({ forma: i })}><Brasao brasao={{ ...brasao, forma: i }} tamanho={78} />{n}</Opcao>)}
          </div>
        )}
      </Cartao>
    </>
  );
}
