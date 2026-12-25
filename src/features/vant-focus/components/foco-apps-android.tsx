/* Android only: the list of apps to block (Android has no system picker). Search + one tap each. */
import { useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { Folha } from "@/shared/components/vant-ui";
import { Cartao, COR, haptic } from "@/components/financas/planejar/ui";
import { vantFocus, type AppAndroid } from "../api/ponte";
import { useAcaoFoco, useEstadoFoco } from "../api/use-foco";

export function FocoAppsAndroid({ aberta, onFechar }: { aberta: boolean; onFechar: () => void }) {
  const [apps, setApps] = useState<AppAndroid[] | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [busca, setBusca] = useState("");
  const acao = useAcaoFoco();
  // 10/12: with the Focus on, an empty list cannot be saved (it would drop every block silently)
  const vazioProibido = useEstadoFoco().data?.ativo === true && marcados.size === 0;
  useEffect(() => {
    if (!aberta) return;
    void vantFocus.listarApps().then((l) => {
      setApps([...l].sort((a, b) => Number(a.sistema) - Number(b.sistema) || a.nome.localeCompare(b.nome, "pt-BR")));
      setMarcados(new Set(l.filter((a) => a.escolhido).map((a) => a.pacote)));
    });
  }, [aberta]);
  const visiveis = useMemo(() => (apps ?? []).filter((a) => a.nome.toLowerCase().includes(busca.trim().toLowerCase())), [apps, busca]);
  const alternar = (p: string) => { haptic(); setMarcados((m) => { const n = new Set(m); if (n.has(p)) n.delete(p); else n.add(p); return n; }); };

  return (
    <Folha aberta={aberta} onFechar={onFechar} titulo="Apps para bloquear" sub={`${marcados.size} escolhido${marcados.size === 1 ? "" : "s"}`}>
      <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar app" aria-label="Buscar app"
        className="h-11 rounded-[12px] px-3.5 text-[15px] outline-none" style={{ background: COR.surface2, border: `1px solid ${COR.borda}`, color: COR.texto }} />
      <Cartao className="py-1">
        {apps === null && <p className="py-3 text-[14px]" style={{ color: COR.sub }}>Carregando apps…</p>}
        {visiveis.map((a, i) => (
          <button key={a.pacote} type="button" onClick={() => alternar(a.pacote)} aria-pressed={marcados.has(a.pacote)}
            className="w-full flex items-center gap-3 py-3 text-left" style={{ borderTop: i ? "1px solid rgba(255,255,255,.06)" : "none" }}>
            <span className="flex-1 min-w-0 text-[15px] font-semibold truncate" style={{ color: COR.texto }}>{a.nome}</span>
            <span className="w-6 h-6 rounded-[8px] grid place-items-center shrink-0"
              style={marcados.has(a.pacote) ? { background: COR.ouro, color: "#141005" } : { border: `1px solid ${COR.borda}` }}>
              {marcados.has(a.pacote) && <Check className="w-4 h-4" strokeWidth={3} />}
            </span>
          </button>
        ))}
      </Cartao>
      {vazioProibido && <p className="text-[13px]" style={{ color: COR.sub }}>Com o Focus ligado, escolha pelo menos um app. Para parar o bloqueio, use a saída de emergência.</p>}
      <button type="button" disabled={acao.isPending || vazioProibido} onClick={() => acao.mutate({ tipo: "definirApps", pacotes: [...marcados] }, { onSuccess: onFechar })}
        className="h-12 rounded-[14px] text-[15px] font-black disabled:opacity-60" style={{ background: COR.ouro, color: "#141005" }}>
        Salvar
      </button>
    </Folha>
  );
}
