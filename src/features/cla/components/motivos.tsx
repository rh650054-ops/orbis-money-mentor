/* Rows of a bottom sheet, and the reasons of a report: the same ones as the community. */
import type { ReactNode } from "react";
import { MOTIVOS, type MotivoDenuncia } from "@/features/moderacao";
import { CORAL } from "./pecas";

export function LinhaFolha({ children, onClick, perigo, disabled }: { children: ReactNode; onClick: () => void; perigo?: boolean; disabled?: boolean }) {
  return <button type="button" disabled={disabled} onClick={onClick} className="w-full min-h-[50px] flex items-center gap-3 text-left text-[15px] font-bold disabled:opacity-50" style={{ color: perigo ? CORAL : "#fff" }}>{children}</button>;
}
export function Motivos({ onEscolher, disabled }: { onEscolher: (m: MotivoDenuncia) => void; disabled?: boolean }) {
  return <div>{MOTIVOS.map(([m, texto]) => <LinhaFolha key={m} disabled={disabled} onClick={() => onEscolher(m)}>{texto}</LinhaFolha>)}</div>;
}
