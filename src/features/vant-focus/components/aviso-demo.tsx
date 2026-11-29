/* The demonstration is always said in words (Rick, 19:38): no app is really blocked in this build. */
import { COR } from "@/components/financas/planejar/ui";

export function AvisoDemo({ curto }: { curto?: boolean }) {
  return (
    <p role="note" className="rounded-[12px] px-3 py-2 text-[12.5px] font-semibold"
      style={{ background: "rgba(245,184,0,.1)", border: "1px solid rgba(245,184,0,.35)", color: COR.ouro }}>
      {curto ? "Demonstração · nenhum app é bloqueado de verdade" : "Demonstração: as telas e os tempos funcionam, mas o bloqueio real dos apps ainda não está disponível neste build (aguarda a aprovação da Apple)."}
    </p>
  );
}
