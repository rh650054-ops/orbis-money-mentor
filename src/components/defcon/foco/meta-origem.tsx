/* 09/12 (Rick, P0 metas): under the day's goal, a discreet line says where it comes from
   (custom for today · the mission · the planning) and offers the one switch that makes sense. */
import type { MetaDoDia } from "@/shared/lib/meta-viavel";
import { brl0 } from "./foco-tipos";
import { alternativa, rotuloOrigem } from "./meta-hoje";

export function MetaOrigem({ m, salvando, onAcao }: { m: MetaDoDia | null; salvando: boolean; onAcao: (a: "restaurar" | "missao" | "planejamento") => void }) {
  if (!m) return null;
  const alt = alternativa(m);
  const valorMissao = m.missao && m.origem !== "missao" ? ` (${brl0(Math.ceil(m.missao.faturar / 10) * 10)})` : "";
  return (
    <p className="text-[11.5px] mt-1.5 flex flex-wrap items-center gap-x-1.5" style={{ color: "var(--orbis-fg-3)" }} data-testid="meta-origem">
      <span>{rotuloOrigem(m.origem)}</span>
      {alt && <>
        <span aria-hidden>·</span>
        <button type="button" disabled={salvando} onClick={() => onAcao(alt.acao)} className="font-bold underline underline-offset-2" style={{ color: "var(--orbis-fg-2)" }}>
          {alt.rotulo}{alt.acao === "missao" ? valorMissao : ""}
        </button>
      </>}
    </p>
  );
}
