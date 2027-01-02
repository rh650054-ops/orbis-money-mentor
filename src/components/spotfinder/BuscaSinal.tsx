import { useState } from "react";
import { ChevronDown, Loader2, LocateFixed, MapPin, Search, X } from "lucide-react";
import { CARTAO, GOLD, LINHA, RAIOS, TXT2, TXT3, type Cidade } from "./caca-lib";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function SeletorCidade({ cidades, atual, onEscolher, onFechar }: { cidades: Cidade[]; atual: string; onEscolher: (c: Cidade) => void; onFechar: () => void }) {
  const [q, setQ] = useState("");
  const lista = cidades.filter((c) => !q || norm(c.cidade).includes(norm(q)) || norm(c.uf) === norm(q));
  return (
    <div className="border-t px-3 pb-3" style={{ borderColor: LINHA }}>
      <div className="flex items-center gap-2.5 h-[50px]">
        <Search className="w-4 h-4 shrink-0" style={{ color: TXT3 }} />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Digite a cidade" className="flex-1 min-w-0 bg-transparent outline-none text-[16px] text-foreground placeholder:text-[#7e7869]" />
        <button type="button" aria-label="Fechar cidades" onClick={onFechar} className="w-11 h-11 -mr-2 flex items-center justify-center" style={{ color: TXT2 }}><X className="w-4 h-4" /></button>
      </div>
      <div className="flex flex-wrap gap-2 max-h-[200px] overflow-y-auto">
        {lista.map((c) => (
          <button key={`${c.cidade}-${c.uf}`} type="button" onClick={() => onEscolher(c)} className="h-11 rounded-full px-4 text-[14px] font-bold"
            style={atual === c.cidade ? { background: "rgba(245,184,0,.13)", border: `1px solid ${GOLD}`, color: GOLD } : { background: "#1b1b1b", border: `1px solid ${LINHA}`, color: "#f4f1ea" }}>
            {c.cidade} · {c.uf}
          </button>
        ))}
        {lista.length === 0 && <p className="text-[13px] px-1" style={{ color: TXT2 }}>Ainda não mapeada. Use o GPS ou peça pro suporte.</p>}
      </div>
    </div>
  );
}

export function FormBusca({ city, uf, lugar, setLugar, cidades, escolhendo, setEscolhendo, onCidade, onPerto, onBuscar, loading }: {
  city: string; uf: string; lugar: string; setLugar: (v: string) => void; cidades: Cidade[];
  escolhendo: boolean; setEscolhendo: (v: boolean) => void; onCidade: (c: Cidade) => void;
  onPerto: () => void; onBuscar: () => void; loading: boolean;
}) {
  return (
    <>
      <div className="rounded-[18px] overflow-hidden" style={CARTAO}>
        <button type="button" aria-expanded={escolhendo} onClick={() => setEscolhendo(!escolhendo)} className="w-full h-[52px] px-4 flex items-center gap-3 text-left">
          <MapPin className="w-[18px] h-[18px] shrink-0" style={{ color: GOLD }} />
          <span className="flex-1 min-w-0 truncate text-[16px] font-bold" style={{ color: city ? undefined : TXT3 }}>{city ? `${city}${uf ? ` · ${uf}` : ""}` : "Escolher cidade"}</span>
          <ChevronDown className="w-5 h-5 shrink-0 transition-transform" style={{ color: TXT3, transform: escolhendo ? "rotate(180deg)" : undefined }} />
        </button>
        {escolhendo && <SeletorCidade cidades={cidades} atual={city} onFechar={() => setEscolhendo(false)} onEscolher={onCidade} />}
        <div className="h-[52px] px-4 flex items-center gap-3 border-t" style={{ borderColor: LINHA }}>
          <Search className="w-[18px] h-[18px] shrink-0" style={{ color: TXT3 }} />
          <input value={lugar} onChange={(e) => setLugar(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") onBuscar(); }}
            placeholder="bairro, rua ou avenida" className="flex-1 min-w-0 bg-transparent outline-none text-[16px] font-bold text-foreground placeholder:text-[#7e7869] placeholder:font-medium" />
          {lugar && <button type="button" aria-label="Limpar lugar" onClick={() => setLugar("")} className="w-11 h-11 -mr-3 flex items-center justify-center" style={{ color: TXT2 }}><X className="w-4 h-4" /></button>}
        </div>
      </div>
      <div className="flex gap-2.5 mt-3 pb-[5px]">
        <button type="button" onClick={onPerto} disabled={loading} className="orbis-cta flex-1 disabled:opacity-60">
          {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <LocateFixed className="w-5 h-5" strokeWidth={2.4} />} PERTO DE MIM
        </button>
        <button type="button" onClick={onBuscar} disabled={loading} className="orbis-press h-[54px] px-5 rounded-[16px] text-[15px] font-extrabold text-foreground disabled:opacity-60" style={{ background: "#1b1b1b", border: `1px solid ${LINHA}` }}>BUSCAR</button>
      </div>
    </>
  );
}

/** After a search the form becomes one line: where, and a way to change it. */
export function BarraLugar({ texto, gps, onTrocar }: { texto: string; gps: boolean; onTrocar: () => void }) {
  return (
    <button type="button" onClick={onTrocar} className="orbis-press w-full min-h-[52px] rounded-[18px] px-4 py-2 flex items-center gap-3 text-left" style={CARTAO}>
      {gps ? <LocateFixed className="w-[18px] h-[18px] shrink-0" style={{ color: GOLD }} /> : <MapPin className="w-[18px] h-[18px] shrink-0" style={{ color: GOLD }} />}
      <span className="flex-1 min-w-0 text-[15px] font-bold leading-snug text-foreground">{texto}</span>
      <span className="text-[14px] font-extrabold shrink-0" style={{ color: GOLD }}>Trocar</span>
    </button>
  );
}

export function Raios({ raio, onMudar }: { raio: number; onMudar: (r: number) => void }) {
  return (
    <div role="group" aria-label="Distância da busca" className="grid grid-cols-3 gap-1 p-1 rounded-[16px]" style={CARTAO}>
      {RAIOS.map((r) => (
        <button key={r} type="button" aria-pressed={raio === r} onClick={() => onMudar(r)} className="h-11 rounded-[12px] text-[14px] font-extrabold transition-colors"
          style={raio === r ? { background: "rgba(245,184,0,.15)", color: GOLD } : { color: TXT2 }}>{r} km</button>
      ))}
    </div>
  );
}
