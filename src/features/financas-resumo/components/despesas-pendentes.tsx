/* E5 (Rick, 29/11/2026): minimal card of the Resumo, only when the bank has something the seller
   must answer. Name, value, date and time; "Trabalho / Pessoal", or "Mesmo gasto / Gastos
   diferentes" for a possible duplicate; every answer can be undone. Never shown during the DEFCON
   (it lives in Finanças) and never a new tab. */
import { useState } from "react";
import type { Decisao, Pendencia } from "../api/despesas-pendencias-schema";
import { COR, hora, Moldura, reais, Titulo } from "./pecas";

const ROTULO: Record<Decisao, string> = { trabalho: "Trabalho", pessoal: "Pessoal", mesma: "Mesmo gasto", diferentes: "Gastos diferentes" };
const FEITO: Record<Decisao, string> = { trabalho: "Marcado como trabalho", pessoal: "Marcado como pessoal", mesma: "Contado uma vez só", diferentes: "Contados separados" };
const VISIVEIS = 3;

/** First day of the previous month: an answer about last month still changes last month. */
export const inicioMesAnterior = (inicioMes: string) => {
  const [a = 0, m = 1] = inicioMes.split("-").map(Number);
  return m === 1 ? `${a - 1}-12-01` : `${a}-${String(m - 1).padStart(2, "0")}-01`;
};

export const quandoFoi = (dia: string, quando: string | null) => {
  const [, m, d] = dia.split("-");
  return `${d}/${m}${quando ? ` · ${hora(quando)}` : ""}`;
};

function Botao({ children, onClick, ouro, disabled }: { children: string; onClick: () => void; ouro?: boolean; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className="flex-1 min-h-11 rounded-xl text-[13.5px] font-extrabold active:opacity-70 disabled:opacity-50"
      style={ouro ? { background: COR.ouro, color: "#1A1200" } : { background: "rgba(255,255,255,.06)", color: COR.texto, border: `1px solid ${COR.borda}` }}>
      {children}
    </button>
  );
}

// E8: the category first (the bank's name, like "TECNOLOGIA LTDA" for a ride app, says little), the bank's name below
const GRUPO: Record<string, string> = { transporte: "Transporte", alimentacao: "Alimentação", outros: "Outro gasto", compra: "Compra de mercadoria" };
const titulo = (p: Pendencia) => (p.grupo === "transporte" && /uber|99|tecnologia|ride|pop/i.test(p.nome) ? "Transporte por app" : GRUPO[p.grupo] ?? p.nome);

function Item({ p, feito, ocupado, onDecidir, onDesfazer }: { p: Pendencia; feito?: Decisao; ocupado: boolean; onDecidir: (d: Decisao) => void; onDesfazer: () => void }) {
  const duplicidade = p.tipo === "duplicidade" && p.manual;
  const [a, b]: [Decisao, Decisao] = duplicidade ? ["mesma", "diferentes"] : ["trabalho", "pessoal"];
  return (
    <li className="py-3" style={{ borderTop: `1px solid ${COR.linha}` }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[14px] font-bold truncate" style={{ color: COR.texto }}>{titulo(p)}</p>
          <p className="text-[12px] mt-0.5 truncate" style={{ color: COR.mute }}>{p.nome} · {quandoFoi(p.dia, p.quando)}</p>
        </div>
        <p className="text-[16px] font-black tabular-nums shrink-0" style={{ color: COR.texto }}>{reais(p.valor)}</p>
      </div>
      {duplicidade && p.manual && (
        <p className="text-[12.5px] mt-1.5" style={{ color: COR.sub }}>
          Parece o mesmo que você anotou: {p.manual.nome} · {reais(p.manual.valor)} · {quandoFoi(p.manual.dia, p.manual.quando)}
        </p>
      )}
      {feito ? (
        <div className="flex items-center justify-between gap-2 mt-2">
          <p className="text-[13px] font-bold" style={{ color: COR.verde }}>{FEITO[feito]}</p>
          <button type="button" onClick={onDesfazer} disabled={ocupado} className="min-h-11 px-2 text-[13px] font-extrabold" style={{ color: COR.ouro }}>Desfazer</button>
        </div>
      ) : (
        <div className="flex gap-2 mt-2.5">
          <Botao ouro onClick={() => onDecidir(a)} disabled={ocupado}>{ROTULO[a]}</Botao>
          <Botao onClick={() => onDecidir(b)} disabled={ocupado}>{ROTULO[b]}</Botao>
        </div>
      )}
    </li>
  );
}

export function DespesasPendentes({ pendencias, ocupado = false, embutido = false, onDecidir, onDesfazer }: {
  pendencias: Pendencia[]; ocupado?: boolean; embutido?: boolean;
  onDecidir: (p: Pendencia, d: Decisao) => Promise<unknown>; onDesfazer: (p: Pendencia, d: Decisao) => Promise<unknown>;
}) {
  // answered in this visit: stays on the card with "Desfazer" until the page is left
  const [feitos, setFeitos] = useState<{ p: Pendencia; d: Decisao }[]>([]);
  const [todos, setTodos] = useState(false);
  const [erro, setErro] = useState(false);
  // 29/11 (Rick): the most relevant first (this month, then the larger amounts); older ones stay behind "Ver mais"
  const mes = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
  const relevancia = (p: Pendencia) => (p.dia.startsWith(mes) ? 1e9 : 0) + p.valor;
  const abertas = pendencias.filter((p) => !feitos.some((f) => f.p.banco_id === p.banco_id)).sort((a, b) => relevancia(b) - relevancia(a));
  if (abertas.length === 0 && feitos.length === 0) return null;
  const lista = [...feitos.map((f) => ({ p: f.p, d: f.d as Decisao | undefined })), ...abertas.map((p) => ({ p, d: undefined as Decisao | undefined }))];
  const mostrar = todos ? lista : lista.slice(0, VISIVEIS + feitos.length);
  const tentar = async (fn: () => Promise<unknown>, depois: () => void) => {
    setErro(false);
    try { await fn(); depois(); } catch { setErro(true); }
  };
  const decidir = (p: Pendencia, d: Decisao) => tentar(() => onDecidir(p, d), () => setFeitos((f) => [{ p, d }, ...f]));
  const desfazer = (p: Pendencia, d: Decisao) => tentar(() => onDesfazer(p, d), () => setFeitos((f) => f.filter((x) => x.p.banco_id !== p.banco_id)));
  return (
    <Moldura embutido={embutido} rotulo="Gastos para conferir" tom={abertas.length ? "ouro" : "normal"}
      titulo={<Titulo cor={COR.ouro}>{abertas.length ? `${abertas.length} ${abertas.length === 1 ? "gasto" : "gastos"} do banco para conferir` : "Tudo conferido"}</Titulo>}>
      {abertas.length > 0 && !embutido && <p className="text-[12.5px] mt-1.5 mb-1" style={{ color: COR.mute }}>Até você responder, o lucro desses dias fica como não apurado.</p>}
      {erro && <p className="text-[12.5px] mt-1.5" style={{ color: COR.vermelho }}>Não consegui salvar. Tenta de novo.</p>}
      <ul className="mt-1">
        {mostrar.map(({ p, d }) => (
          <Item key={p.banco_id} p={p} feito={d} ocupado={ocupado} onDecidir={(x) => decidir(p, x)} onDesfazer={() => d && desfazer(p, d)} />
        ))}
      </ul>
      {!todos && lista.length > mostrar.length && (
        <button type="button" onClick={() => setTodos(true)} className="min-h-11 text-[13.5px] font-extrabold text-left" style={{ color: COR.ouro }}>
          Ver mais {lista.length - mostrar.length}{embutido ? " · pode deixar pra depois" : ""}
        </button>
      )}
    </Moldura>
  );
}
