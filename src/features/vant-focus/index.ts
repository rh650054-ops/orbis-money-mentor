// VANT Focus (29/11/2026): the app blocker tied to the DEFCON (Rick's spec of 17:05).
export { vantFocus, type EstadoFoco, type EventoFoco, type Autorizacao, type AppAndroid } from "./api/ponte";
export { useFocoDefcon, type DefconParaFoco } from "./hooks/use-foco-defcon";
export { FocoLinhaInicio } from "./components/foco-linha-inicio";
export { FocoAoVivo } from "./components/foco-ao-vivo";
export { jornada as jornadaFoco } from "./lib/sessao";
