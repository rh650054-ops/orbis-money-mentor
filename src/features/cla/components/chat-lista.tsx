/* The conversation: mine on the right, the others with their photo, game notices in gold in the middle. */
import { CalendarCheck, Flame, Megaphone, Swords, UserPlus, type LucideIcon } from "lucide-react";
import { X1Avatar } from "@/components/x1/X1Avatar";
import { horaDe, type ItemChat } from "../lib/chat";
import type { Mensagem } from "../types";
import { APAGADO, OURO } from "./pecas";

const ICONE: Record<string, LucideIcon> = { saiu: Flame, meta: Megaphone, entrou: UserPlus, semana: CalendarCheck, vespera: Swords, guerra: Swords };
const Hora = ({ em }: { em: string }) => <span className="ml-2 text-[11px] tabular-nums whitespace-nowrap" style={{ color: "#a39b8d" }}>{horaDe(em)}</span>;
const BALAO = "rounded-[18px] px-3.5 py-2 text-[15px] leading-snug break-words [overflow-wrap:anywhere]";

function DoOutro({ m, seguida, onTocar }: { m: Mensagem; seguida: boolean; onTocar: (m: Mensagem) => void }) {
  return (
    <li className={`flex items-end gap-2 max-w-[86%] ${seguida ? "" : "mt-2"}`}>
      <span className="w-8 shrink-0">{!seguida && <X1Avatar url={m.avatar} nome={m.nome} size={32} cor="#6b665c" />}</span>
      {m.denunciada
        ? <p className={`${BALAO} text-[13.5px] italic`} style={{ border: "1px dashed #3a3833", color: APAGADO }}>Você denunciou essa mensagem</p>
        : <button type="button" onClick={() => onTocar(m)} aria-label={`${m.nome}: ${m.texto}. Toque pra denunciar ou bloquear`} className={`${BALAO} rounded-bl-[6px] text-left min-w-0`} style={{ background: "#1b1a20", color: "#fff" }}>
            {!seguida && <b className="block text-[12.5px] font-extrabold" style={{ color: OURO }}>{m.nome}</b>}{m.texto}<Hora em={m.em} />
          </button>}
    </li>
  );
}

export function ChatLista({ itens, enviando, onTocar }: { itens: ItemChat[]; enviando?: string; onTocar: (m: Mensagem) => void }) {
  return (
    <ol className="flex flex-col gap-1 pb-4" aria-label="Conversa do clã" aria-live="polite">
      {itens.map((x) => {
        if (x.tipo === "dia") return <li key={x.id} className="self-center mt-3 mb-1 text-[11px] font-black tracking-[.1em] uppercase" style={{ color: APAGADO }}>{x.texto}</li>;
        if (x.tipo === "aviso") { const Icone = ICONE[x.aviso] ?? Flame; return <li key={x.id} className="self-center flex items-center gap-1.5 my-1.5 text-[12.5px] font-bold text-center" style={{ color: "#c9a13a" }}><Icone className="w-3.5 h-3.5 shrink-0" />{x.texto}</li>; }
        if (!x.m.eu) return <DoOutro key={x.id} m={x.m} seguida={x.seguida} onTocar={onTocar} />;
        return <li key={x.id} className={`self-end max-w-[78%] ${x.seguida ? "" : "mt-2"}`}><p className={`${BALAO} rounded-br-[6px]`} style={{ background: "#3a2b05", color: "#fff" }}>{x.m.texto}<Hora em={x.m.em} /></p></li>;
      })}
      {enviando && <li className="self-end max-w-[78%] opacity-60"><p className={`${BALAO} rounded-br-[6px]`} style={{ background: "#3a2b05", color: "#fff" }}>{enviando}<span className="ml-2 text-[11px]" style={{ color: "#a39b8d" }}>enviando</span></p></li>}
    </ol>
  );
}
