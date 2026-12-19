/* X1 de times (19/12/2026): montar os times na hora de abrir a Sala — quantos times (2–4),
   quantos por time (1–4, a sala vai até 8), o nome de cada time, em qual você joga, e pra qual
   time vai quem você está chamando. Só pontos: o time soma o que os integrantes venderem. */
import { TIMES_QTD, TIMES_POR_TIME, combinacaoValida, nomePadraoTime, nomeDoTime, type TimesCfg } from "./x1-sala-lib";

const GOLD = "#F5B800";


function Chip({ on, disabled, onClick, children }: { on: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="h-8 px-3 rounded-full text-[11px] font-black disabled:opacity-30"
      style={on ? { background: "#1a1305", border: `1px solid ${GOLD}`, color: GOLD } : { background: "#16151a", border: "1px solid #2a2823", color: "#e9e4d8" }}>
      {children}
    </button>
  );
}

/** Card de configuração. `onEstrutura` avisa quando times/tamanho/seu time mudam (a página limpa os chamados). */
export function SalaTimesConfig({ cfg, onChange, onEstrutura }: { cfg: TimesCfg; onChange: (c: TimesCfg) => void; onEstrutura: () => void }) {
  const mudarEstrutura = (c: TimesCfg) => { onChange({ ...c, meu: Math.min(c.meu, c.n - 1), ativo: Math.min(c.ativo, c.n - 1) }); onEstrutura(); };
  return (
    <div className="rounded-[20px] border p-3.5" style={{ background: "#0e0e10", borderColor: "#22201a" }}>
      <p className="text-[10px] font-black tracking-[.16em]" style={{ color: "#8a8378" }}>QUANTOS TIMES</p>
      <div className="flex gap-1.5 mt-2">
        {TIMES_QTD.map((n) => <Chip key={n} on={cfg.n === n} disabled={!combinacaoValida(n, cfg.porTime)} onClick={() => mudarEstrutura({ ...cfg, n })}>{n}</Chip>)}
      </div>
      <p className="text-[10px] font-black tracking-[.16em] mt-3" style={{ color: "#8a8378" }}>PESSOAS POR TIME</p>
      <div className="flex gap-1.5 mt-2">
        {TIMES_POR_TIME.map((p) => <Chip key={p} on={cfg.porTime === p} disabled={!combinacaoValida(cfg.n, p)} onClick={() => mudarEstrutura({ ...cfg, porTime: p })}>{p}</Chip>)}
      </div>
      <p className="text-[10px] font-black tracking-[.16em] mt-3" style={{ color: "#8a8378" }}>NOME DOS TIMES · TOQUE EM "EU" NO SEU</p>
      <div className="space-y-1.5 mt-2">
        {Array.from({ length: cfg.n }, (_, i) => (
          <div key={i} className="flex gap-1.5">
            <input aria-label={`Nome do time ${i + 1}`} value={cfg.nomes[i] ?? ""} maxLength={24} placeholder={i === 0 ? "Ex: São Paulo" : i === 1 ? "Ex: Rio de Janeiro" : nomePadraoTime(i)}
              onChange={(e) => onChange({ ...cfg, nomes: cfg.nomes.map((x, j) => (j === i ? e.target.value : x)) })}
              className="flex-1 h-10 px-3 rounded-[12px] text-[13.5px] text-white outline-none" style={{ background: "#16151a", border: "1px solid #2a2823" }} />
            <Chip on={cfg.meu === i} onClick={() => mudarEstrutura({ ...cfg, meu: i })}>EU</Chip>
          </div>
        ))}
      </div>
      <p className="text-[10.5px] mt-3 leading-snug" style={{ color: "#8a8378" }}>
        {cfg.n} times de {cfg.porTime} = {cfg.n * cfg.porTime} pessoas. Cada time soma o que os integrantes venderem no DEFCON hoje; ganha a maior soma. Só pontos, sem aposta. O nome dá pra trocar depois.
      </p>
    </div>
  );
}

/** Abas "chamando pro time X" com a ocupação de cada time (o dono já conta no time dele). */
export function TimesAlvo({ cfg, ocupacao, onAtivo }: { cfg: TimesCfg; ocupacao: number[]; onAtivo: (i: number) => void }) {
  return (
    <div className="flex gap-1.5 flex-wrap mt-2">
      <span className="text-[10px] font-black tracking-[.14em] self-center" style={{ color: "#8a8378" }}>CHAMANDO PRO</span>
      {Array.from({ length: cfg.n }, (_, i) => (
        <Chip key={i} on={cfg.ativo === i} onClick={() => onAtivo(i)}>{nomeDoTime(cfg, i)} · {ocupacao[i] ?? 0}/{cfg.porTime}</Chip>
      ))}
    </div>
  );
}
