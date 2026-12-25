/* The Arena X1: duels and rooms on real sales, for points only (25/12/2026: no wallet, stake or prize in any build).
   Shared by the web/Android routes and by the iPhone app. */
import { Navigate, Route } from "react-router-dom";
import { lazyWithReload } from "@/shared/lib/lazy-with-reload";

const X1 = lazyWithReload(() => import("@/pages/X1"));
const X1Escolher = lazyWithReload(() => import("@/pages/X1Escolher"));
const X1Luta = lazyWithReload(() => import("@/pages/X1Luta"));
const X1Sala = lazyWithReload(() => import("@/pages/X1Sala"));
const X1SalaNova = lazyWithReload(() => import("@/pages/X1SalaNova"));

export function rotasX1() {
  return [
    <Route key="x1" path="/x1" element={<X1 />} />,
    // the old wallet address (closed on 25/12/2026) opens the Arena
    <Route key="x1-carteira" path="/x1/carteira" element={<Navigate to="/x1" replace />} />,
    <Route key="x1-escolher" path="/x1/escolher" element={<X1Escolher />} />,
    <Route key="x1-luta" path="/x1/luta/:id" element={<X1Luta />} />,
    // Sala de Competição (X1 em grupo): abrir · placar ao vivo · chamar mais
    <Route key="x1-sala-nova" path="/x1/sala/nova" element={<X1SalaNova />} />,
    <Route key="x1-sala" path="/x1/sala/:id" element={<X1Sala />} />,
    <Route key="x1-sala-chamar" path="/x1/sala/:id/chamar" element={<X1SalaNova />} />,
  ];
}
