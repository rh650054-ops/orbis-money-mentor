/* TEMPORARY: the calls back with an invented person, only on preview links. Never merged. */
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { HeaderV9, HeroCard, SemanaRow } from "@/components/dashboard/Dashboard";
import { BoaParada } from "../components/boa-parada";
import { OutroDia } from "../components/outro-dia";
import { QuandoVolta } from "../components/quando-volta";
import { VoltaCard } from "../components/volta-card";
import { voltaKeys } from "../api/use-volta";
import { textosDaVolta } from "../lib/textos";
import type { Volta } from "../types";

const U = "teste-visual";
const d3: Volta = {
  hoje: "2026-12-31", ultima: "2026-12-28", parado: 3, parada: false, volta: null, hora: 9, terceiro: "2026-12-31", setimo: "2027-01-05",
  dias: ["2027-01-01", "2027-01-02", "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07"], ligado: true, tem_aviso: true, chave: null, lugar: 98,
  melhor_dia: { dia: 5, valor: 240 }, melhor_hora: 17, mercadoria: { unidades: 46, valor: 460, nome: "Mentos" },
};
const d7: Volta = { ...d3, hoje: "2027-01-05", parado: 7, dias: ["2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09", "2027-01-11", "2027-01-12"] };
type Tela = "menu" | "aviso" | "inicio" | "quando" | "outro" | "parada" | "defcon";

export default function TesteVoltaPage() {
  const qc = useQueryClient();
  const q = new URLSearchParams(window.location.search);
  const [v, setV] = useState<Volta>(q.get("dia") === "7" ? d7 : d3);
  const [tela, setTela] = useState<Tela>((q.get("tela") as Tela | null) ?? "menu");
  qc.setQueryDefaults(voltaKeys.all, { staleTime: Infinity, refetchOnMount: false, refetchOnWindowFocus: false });
  qc.setQueryData(voltaKeys.byUser(U), v);
  if (!window.location.hostname.endsWith(".vercel.app")) return null;
  const comecar = (x: Volta, t: Tela) => { setV(x); setTela(t); };
  const aviso = textosDaVolta(v).filter((t) => t.desde <= Date.parse(`${v.hoje}T09:00:00-03:00`)).at(-1);
  const silencio = <style>{'[aria-label^="Notifications"]{display:none!important}'}</style>;
  const menu = (
    <div className="min-h-screen bg-black text-[#F4F1EA] px-6 py-14 space-y-3">
      <p className="text-[24px] font-black">Quem parou de vender</p>
      <p className="text-[14px] pb-3" style={{ color: "#B9B3A6" }}>Teste com uma pessoa inventada. Nada é salvo e ninguém recebe aviso.</p>
      {([["3º dia: o aviso no celular", d3, "aviso"], ["3º dia: abriu o app", d3, "inicio"], ["7º dia: o último aviso", d7, "aviso"], ["7º dia: abriu o app", d7, "inicio"]] as const).map(([nome, x, t]) => (
        <button key={nome} type="button" onClick={() => comecar(x, t)} className="block w-full text-left rounded-[16px] px-4 py-4 text-[17px] font-bold" style={{ background: "#141414", border: "1px solid rgba(245,184,0,.35)" }}>{nome}</button>
      ))}
    </div>
  );
  const telas: Record<Tela, JSX.Element> = {
    menu,
    aviso: (
      <div className="min-h-screen px-4 pt-20 text-center text-white" style={{ background: "linear-gradient(180deg,#14161C,#0A0B0E)" }}>
        <p className="text-[76px] font-semibold leading-none">9:00</p>
        <p className="mt-2 text-[15px]" style={{ color: "#D8D8DC" }}>{v.parado === 7 ? "terça, 5 de janeiro" : "quinta, 31 de dezembro"}</p>
        <button type="button" onClick={() => setTela("quando")} className="mt-40 w-full flex gap-3 rounded-[20px] p-3.5 text-left" style={{ background: "#26262A" }}>
          <img src="/vant-icon-192.png" alt="" className="flex-none rounded-[10px] w-10 h-10" />
          <span><small className="block text-[12px]" style={{ color: "#AAA6A0" }}><b>VANT</b> · agora</small><b className="block text-[14.5px] leading-tight">{aviso?.titulo}</b><span className="block text-[13.5px] mt-0.5" style={{ color: "#D4D0C8" }}>{aviso?.corpo}</span></span>
        </button>
      </div>
    ),
    inicio: (
      <div className="min-h-screen bg-background px-5 pt-5 pb-10 space-y-7 max-w-2xl mx-auto" onClickCapture={(e) => {
        const b = (e.target as HTMLElement).closest("button"); e.stopPropagation(); e.preventDefault();
        if (b?.textContent?.match(/DIZER QUANDO|VER$/)) setTela("quando"); else if (b?.textContent?.includes("mudar o dia")) setTela("outro"); else if (b?.textContent?.match(/COME/i)) setTela("defcon");
      }}>
        <HeaderV9 nome="Ana" foto={null} onFoto={() => undefined} chama={null} />
        <div className="orbis-um-aviso"><div><VoltaCard userId={U} diaria={200} vendidoHoje={0} /></div></div>
        <div>
          <SemanaRow workingDays={["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]} diasTrabalhados={["2026-12-28"]} folgaMissao={null} />
          <HeroCard faturamento={3620} meta={4800} diaria={200} vendidoHoje={0} metaHoje={200} descanso={false} onEditMeta={() => undefined} onFoco={() => undefined} />
        </div>
      </div>
    ),
    quando: <QuandoVolta v={v} diaria={200} recorde={12} salvando={false} onHoje={() => setTela("defcon")} onOutro={() => setTela("outro")} onParada={() => { setV({ ...v, parada: true }); setTela("parada"); }} onFechar={() => setTela("inicio")} />,
    outro: <OutroDia v={v} chama salvando={false} onVoltar={() => setTela("quando")} onMarcar={(dia, hora) => { setV({ ...v, parada: false, volta: { dia, hora } }); setTela("inicio"); }} />,
    parada: <BoaParada v={v} salvando={false} onInicio={() => setTela("inicio")} onDesfazer={() => { setV({ ...v, parada: false }); setTela("quando"); }} />,
    defcon: (
      <div className="min-h-screen bg-black text-[#F4F1EA] px-6 py-24 text-center">
        <p className="text-[20px] font-black mb-6">Daqui abre o DEFCON de sempre.</p>
        <button type="button" onClick={() => setTela("menu")} className="font-bold underline">voltar pro teste</button>
      </div>
    ),
  };
  return <>{silencio}{telas[tela]}{tela !== "menu" && tela !== "defcon" && !q.get("limpo") && <button type="button" onClick={() => setTela("menu")} className="fixed z-[60] right-3 top-3 rounded-full px-3 h-9 text-[12px] font-bold" style={{ background: "#26262A", color: "#F4F1EA" }}>menu do teste</button>}</>;
}
