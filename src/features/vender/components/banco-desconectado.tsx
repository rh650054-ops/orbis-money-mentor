/* A bank waiting for the seller goes to the top: without it the numbers below are old. */
import { AlertTriangle, Landmark, Loader2 } from "lucide-react";
import type { BancoLigado } from "@/components/conectar/pluggy";
import { COR } from "@/shared/components/vant-ui";

const quando = (iso: string) => {
  const d = new Date(iso), tz = { timeZone: "America/Sao_Paulo" } as const;
  return `${d.toLocaleDateString("pt-BR", { ...tz, day: "2-digit", month: "2-digit" })}, às ${d.toLocaleTimeString("pt-BR", { ...tz, hour: "2-digit", minute: "2-digit" })}`;
};

export function BancoDesconectado({ banco, ligando, onAutorizar }: { banco: BancoLigado; ligando: boolean; onAutorizar: () => void }) {
  return (
    <section className="rounded-[18px] p-4" style={{ background: `${COR.coral}14`, border: `1px solid ${COR.coral}66` }} aria-label="Banco desconectado">
      <div className="flex gap-3">
        <AlertTriangle className="w-[22px] h-[22px] shrink-0" style={{ color: COR.coral }} />
        <div className="min-w-0">
          <p className="text-[16px] font-black leading-snug">{banco.institution_name || "Seu banco"} parou de mandar</p>
          <p className="text-[12.5px]" style={{ color: COR.suave }}>{banco.last_synced_at ? `Última leitura: ${quando(banco.last_synced_at)}` : "Falta autorizar no app do banco"}</p>
        </div>
      </div>
      <button type="button" onClick={onAutorizar} disabled={ligando}
        className="mt-3 w-full h-12 rounded-[15px] inline-flex items-center justify-center gap-2 text-[15px] font-black transition-transform duration-100 active:scale-[0.97] disabled:opacity-60"
        style={{ background: COR.ouro, color: "#1A1200" }}>
        {ligando ? <Loader2 className="w-[18px] h-[18px] animate-spin" /> : <Landmark className="w-[18px] h-[18px]" />} {ligando ? "Abrindo…" : "Autorizar de novo"}
      </button>
    </section>
  );
}
