/* Small crest beside a seller's name (Rick, 25/12: "o brasão pequeno eu gostei"): seller ranking and profile.
   Who has no clan gets nothing: the name stays exactly as it is. */
import { createContext, useContext, type ReactNode } from "react";
import { useClaSelos } from "../api/use-cla";
import type { Selo } from "../types";
import { Brasao } from "./brasao";

const Selos = createContext<Map<string, Selo> | undefined>(undefined);

/** One read for the whole list; each row only looks itself up. */
export function ClaSelosProvider({ ids, children }: { ids: string[]; children: ReactNode }) {
  const { data } = useClaSelos(ids);
  return <Selos.Provider value={data}>{children}</Selos.Provider>;
}

export function ClaSelo({ userId, tamanho = 18, comNome = false }: { userId: string; tamanho?: number; comNome?: boolean }) {
  const s = useContext(Selos)?.get(userId);
  if (!s) return null;
  return (
    <span className="inline-flex items-center gap-1.5 shrink-0 align-middle ml-1.5" title={`Clã ${s.nome}`}>
      <Brasao brasao={s.brasao} tamanho={tamanho} nome={s.nome} />
      {comNome && <span className="text-[13px] font-extrabold" aria-hidden style={{ color: "#F5B800" }}>{s.nome}</span>}
    </span>
  );
}

/** For a screen about one person. */
export function ClaSeloDe(p: { userId: string; tamanho?: number; comNome?: boolean }) {
  return <ClaSelosProvider ids={[p.userId]}><ClaSelo {...p} /></ClaSelosProvider>;
}
