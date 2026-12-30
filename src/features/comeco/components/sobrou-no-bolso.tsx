/* The number of the report: what was left after the costs of the day. */
import { AnimatedNumber } from "@/shared/motion";
import { useResumoDoComeco } from "../api/use-comeco";
import { reais } from "../lib/dias";
import { Caixa, COR } from "./pecas";

export function SobrouNoBolso({ vendeu, gastou }: { vendeu: number; gastou: number }) {
  const sobrou = vendeu - gastou;
  return (
    <Caixa ouro>
      <div className="text-center">
        <p className="text-[15px] font-bold">Sobrou no seu bolso</p>
        <p className="orbis-num text-[32px] font-black leading-tight tracking-[-.03em]" style={{ color: sobrou < 0 ? COR.ruim : COR.ok, textShadow: `0 0 28px ${sobrou < 0 ? "rgba(229,115,127,.45)" : "rgba(61,214,140,.45)"}` }}><AnimatedNumber value={sobrou} format={reais} /></p>
        <div className="mt-2 flex text-[13px]" style={{ color: COR.sub }}>
          <p className="flex-1">Vendeu<br /><b className="orbis-num text-[16px]" style={{ color: "#F4F1EA" }}>{reais(vendeu)}</b></p>
          <p className="flex-1">Gastou<br /><b className="orbis-num text-[16px]" style={{ color: COR.ruim }}>{reais(gastou)}</b></p>
        </div>
      </div>
    </Caixa>
  );
}

/** Inside the real report. Without the numbers it does not show: a cost that did not load is never zero. */
export function SobrouHojeNoBolso({ userId, vendeu }: { userId: string; vendeu: number }) {
  const { data } = useResumoDoComeco(userId);
  return data && vendeu > 0 ? <SobrouNoBolso vendeu={vendeu} gastou={data.gasto_hoje} /> : null;
}
