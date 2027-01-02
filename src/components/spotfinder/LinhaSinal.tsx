import { useState } from "react";
import { Check, ChevronDown, Flame, Navigation } from "lucide-react";
import { formatCurrency } from "@/shared/lib/utils";
import { nomeDoSinal } from "@/components/defcon/DefconSinalSheet";
import { DUR, GOLD, HOT, LINHA, OK, TXT2, TXT3, km, picos, rota, type Duracao, type Sinal } from "./caca-lib";

function Medalha({ pos }: { pos: number }) {
  const est =
    pos === 1 ? { background: "linear-gradient(180deg,#FFC63A,#F5B800)", color: "#1a1305", boxShadow: "0 3px 0 #B88700" }
    : pos === 2 ? { background: "linear-gradient(180deg,#e6eeff,#9FB2CC)", color: "#1a1305", boxShadow: "0 3px 0 #6f7f95" }
    : pos === 3 ? { background: "linear-gradient(180deg,#e0a06a,#CD7F45)", color: "#1a1305", boxShadow: "0 3px 0 #8a5227" }
    : { background: "#1b1b1b", color: TXT2 };
  return <span className="w-9 h-9 rounded-[11px] flex items-center justify-center text-[15px] font-black shrink-0" style={est}>{pos}</span>;
}

function Horas({ horas }: { horas: number[] }) {
  const barras = horas.slice(6, 21);
  const max = Math.max(1, ...barras);
  const pico = picos(horas);
  return (
    <div>
      <p className="text-[13px] font-bold" style={{ color: TXT2 }}>Melhores horas{pico && <> · pico <b className="text-foreground">{pico}</b></>}</p>
      <div className="flex gap-[4px] items-end h-[48px] mt-2.5">
        {barras.map((v, i) => <i key={i} className="flex-1 rounded-[3px]" style={{ height: `${Math.max(8, Math.round((v / max) * 100))}%`, background: v >= max * 0.9 && v > 0 ? GOLD : v >= max * 0.6 && v > 0 ? "rgba(245,184,0,.5)" : "#242424" }} />)}
      </div>
      <div className="flex justify-between text-[12px] mt-1.5" style={{ color: TXT3 }}><span>6h</span><span>9h</span><span>12h</span><span>15h</span><span>18h</span><span>20h</span></div>
    </div>
  );
}

/** One traffic light = one row of the list. Everything that helps to choose is on the closed row. */
export function LinhaSinal({ s, pos, aberta, onDuracao, onJaVendi }: {
  s: Sinal; pos: number; aberta: boolean;
  onDuracao: (osm: number, d: Duracao) => void; onJaVendi: (s: Sinal) => void;
}) {
  const [aberto, setAberto] = useState(aberta);
  const quente = s.rs_hora != null && s.vendedores >= 3;
  const nAval = s.bom + s.medio + s.ruim;
  return (
    <div id={`sinal-${s.osm_id}`} style={pos > 1 ? { borderTop: `1px solid ${LINHA}` } : undefined}>
      <button type="button" aria-expanded={aberto} onClick={() => setAberto((v) => !v)} className="orbis-press w-full text-left flex gap-3 items-start px-4 py-4">
        <Medalha pos={pos} />
        <span className="flex-1 min-w-0">
          <span className="flex items-start justify-between gap-3">
            <span className="text-[16px] font-extrabold leading-snug text-foreground">{nomeDoSinal(s)}</span>
            <span className="shrink-0 text-right">
              {s.rs_hora != null
                ? <span className="orbis-num block text-[18px] font-black leading-snug" style={{ color: OK }}>{formatCurrency(s.rs_hora).replace(/,00$/, "")}<span className="text-[13px] font-bold">/h</span></span>
                : <span className="block text-[13px] font-bold leading-[22px]" style={{ color: s.vendedores ? TXT2 : TXT3 }}>{s.vendedores ? `${s.vendedores} vendedor${s.vendedores === 1 ? "" : "es"}` : "sem venda"}</span>}
            </span>
          </span>
          <span className="flex items-end justify-between gap-2 mt-1">
            <span className="text-[13px] leading-relaxed" style={{ color: TXT2 }}>
              <b className="text-foreground">{km(s.distancia_km)}</b> · {s.densidade} semáforo{s.densidade === 1 ? "" : "s"} em 300 m
              <br />
              {s.duracao ? <>Sinal <b className="text-foreground">{DUR[s.duracao].l.toLowerCase()}</b>, {DUR[s.duracao].s}</> : "Tempo do sinal não medido"}
              {quente && <> · {s.vendedores} vendedores</>}
              {!quente && s.vendedores > 0 && s.vendedores < 3 && <><br />Falta{3 - s.vendedores === 1 ? "" : "m"} {3 - s.vendedores} pra abrir o R$/h</>}
            </span>
            <ChevronDown className="w-5 h-5 shrink-0 transition-transform" style={{ color: TXT3, transform: aberto ? "rotate(180deg)" : undefined }} />
          </span>
          {quente && <span className="inline-flex items-center gap-1 mt-1.5 text-[12px] font-black" style={{ color: HOT }}><Flame className="w-3.5 h-3.5" strokeWidth={2.6} /> QUENTE</span>}
        </span>
      </button>

      {aberto && (
        <div className="px-4 pb-4 space-y-4">
          {s.horas && <Horas horas={s.horas} />}
          {s.duracao
            ? <p className="text-[13px]" style={{ color: TXT2 }}>Tempo do sinal por <b className="text-foreground">{s.duracao_votos} relato{s.duracao_votos === 1 ? "" : "s"}</b>.</p>
            : (
              <div>
                <p className="text-[13px] font-bold text-foreground">Quanto tempo ele fica fechado?</p>
                <div className="grid grid-cols-3 gap-2 mt-2">
                  {(["curto", "medio", "longo"] as Duracao[]).map((k) => (
                    <button key={k} type="button" onClick={() => onDuracao(s.osm_id, k)} className="orbis-press h-[52px] rounded-[14px] text-[14px] font-extrabold leading-tight text-foreground" style={{ background: "#1b1b1b", border: `1px solid ${LINHA}` }}>
                      {DUR[k].l}<span className="block text-[12px] font-medium" style={{ color: TXT2 }}>{DUR[k].s}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          {nAval > 0 && <p className="text-[13px]" style={{ color: TXT2 }}>Avaliado como <b className="text-foreground">{s.bom >= s.ruim ? "bom" : "ruim"}</b> por quem vendeu ({nAval} avaliaç{nAval === 1 ? "ão" : "ões"})</p>}
          <div className="flex gap-2.5">
            <button type="button" onClick={() => window.open(rota(s), "_blank")} className="orbis-press flex-1 h-[50px] rounded-[16px] flex items-center justify-center gap-2 text-[14px] font-black" style={{ background: GOLD, color: "#1a1305" }}>
              <Navigation className="w-4 h-4" strokeWidth={2.6} /> IR AGORA
            </button>
            <button type="button" onClick={() => onJaVendi(s)} className="orbis-press flex-1 h-[50px] rounded-[16px] flex items-center justify-center gap-2 text-[14px] font-black text-foreground" style={{ background: "#1b1b1b", border: `1px solid ${LINHA}` }}>
              <Check className="w-4 h-4" strokeWidth={2.6} /> Já vendi aqui
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
