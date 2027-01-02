import SpotMap from "./SpotMap";
import { nomeDoSinal } from "@/components/defcon/DefconSinalSheet";
import { GOLD, HOT, TXT2, type Sinal } from "./caca-lib";

const tom = (s: Sinal) => (s.rs_hora != null && s.vendedores >= 3 ? "quente" : s.vendedores > 0 ? "testado" : "frio");

/** Map of the answer and its key. Tapping a dot scrolls to the row in the list. */
export function MapaSinais({ center, sinais, comVoce }: { center: { lat: number; lng: number }; sinais: Sinal[]; comVoce: boolean }) {
  const quentes = sinais.filter((s) => s.rs_hora != null).length;
  return (
    // the map library uses z-index up to 1000: without "isolate" it draws over the bottom bar
    <div className="isolate">
      <SpotMap
        center={center}
        spots={[
          ...(comVoce ? [{ id: "eu", name: "Você", lat: center.lat, lng: center.lng, me: true }] : []),
          ...sinais.map((s, i) => ({ id: String(s.osm_id), name: nomeDoSinal(s), lat: s.lat, lng: s.lng, pos: i + 1, tom: tom(s) as "quente" | "testado" | "frio" })),
        ]}
        signals={[]}
        onSelect={(id) => document.getElementById(`sinal-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}
      />
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 px-1">
        {[[HOT, `quente, vendas reais (${quentes})`], [GOLD, "top 3"], ["#6b6555", "só semáforo"]].map(([cor, l]) => (
          <span key={l} className="inline-flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: TXT2 }}><span className="w-2 h-2 rounded-full" style={{ background: cor }} /> {l}</span>
        ))}
      </div>
    </div>
  );
}
