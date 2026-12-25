/* The frame grows with the weeks the clan keeps its pact, and never goes back. */
import type { Brasao as TBrasao } from "../types";
import { Brasao } from "./brasao";
import { Cartao, OURO, Rotulo, SUAVE } from "./pecas";

const MARCOS = [0, 4, 8, 12];
export function MolduraCard({ brasao, nivel, semanas }: { brasao: TBrasao; nivel: number; semanas: number }) {
  const proximo = MARCOS.find((m) => m > semanas);
  const falta = proximo ? proximo - semanas : 0;
  return (
    <Cartao>
      <div className="flex items-center justify-between"><Rotulo>Moldura do clã</Rotulo><p className="text-[12px]" style={{ color: SUAVE }}>{falta ? `${falta === 1 ? "falta 1 semana" : `faltam ${falta} semanas`}` : "completa"}</p></div>
      <p className="text-[15px] font-extrabold mt-1.5">Cresce a cada semana de foco cumprida</p>
      <div className="grid grid-cols-4 gap-1 mt-3 text-center">
        {MARCOS.map((m, i) => (
          <div key={m} style={{ opacity: i + 1 <= nivel ? 1 : 0.55 }}>
            <div className="h-[74px] grid place-items-center"><Brasao brasao={brasao} nivel={i + 1} tamanho={i ? 72 : 56} /></div>
            <p className="text-[12px] font-extrabold mt-1" style={{ color: i + 1 === nivel ? OURO : SUAVE }}>{i + 1 === nivel ? "agora" : m ? `${m} semanas` : "início"}</p>
          </div>
        ))}
      </div>
    </Cartao>
  );
}
