/* TEST BUILD ONLY: the commands at the foot of the race, so the cars move in front of whoever is testing. */
import { useNavigate } from "react-router-dom";
import { Flag } from "lucide-react";
import type { Guerra } from "../types";
import { automatico, estaAutomatico, irPara, rivalVende, timeVende, useTeste, vender } from "./simulador";

const base = "h-[52px] rounded-[14px] text-[12.5px] font-extrabold border active:scale-95 transition-transform";
const cinza = { background: "#16151a", borderColor: "#3a3833", color: "#e9e4d8" };
export function ComandosGuerra({ fase }: { fase: Guerra["fase"] }) {
  useTeste();
  const navigate = useNavigate(), auto = estaAutomatico();
  if (fase === "fim") return <button type="button" className="x1-btn ouro" onClick={() => { irPara(1); navigate("/cla"); }}>COMEÇAR OUTRA SEMANA</button>;
  if (fase !== "vivo") return <button type="button" className="x1-btn ouro" onClick={() => { irPara(6); window.scrollTo(0, 0); }}><Flag className="w-5 h-5" />COMEÇAR A GUERRA</button>;
  return ( // one row, so the race stays visible above it
    <div className="grid grid-cols-[1.5fr_1fr_1fr_1.1fr_1fr] gap-1.5" role="group" aria-label="Comandos do teste">
      <button type="button" className={base} style={{ background: "linear-gradient(180deg,#ff5a6e,#c8172f)", borderColor: "#7a0a1a", color: "#fff" }} onClick={() => vender("eu", 40)}>Eu +R$ 40</button>
      <button type="button" className={base} style={cinza} onClick={() => { timeVende(); }}>Time</button>
      <button type="button" className={base} style={cinza} onClick={() => { rivalVende(); }}>Rival</button>
      <button type="button" className={base} aria-pressed={auto} style={auto ? { background: "#F5B800", borderColor: "#F5B800", color: "#1a1305" } : cinza} onClick={() => automatico(!auto)}>{auto ? "Parar" : "Sozinho"}</button>
      <button type="button" className={base} style={cinza} onClick={() => { irPara(7); window.scrollTo(0, 0); }}>Acabar</button>
    </div>
  );
}
