/* The invite link opened without an account: keep it while the person signs in, then open it. */
import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { avisar } from "@/shared/lib/avisar";

const CHAVE = "vant_cla_link";
const VALE_MS = 24 * 60 * 60_000;
export function ClaLinkPendente() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (loading) return;
    try {
      const codigo = /^\/cla\/entrar\/([a-z0-9]{6,20})$/.exec(pathname)?.[1];
      if (!user) { if (codigo) localStorage.setItem(CHAVE, JSON.stringify({ codigo, em: Date.now() })); return; }
      if (codigo) { localStorage.removeItem(CHAVE); return; }
      if (pathname !== "/") return; // only after sign-in and the first steps, never in the middle of them
      const g = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as { codigo: string; em: number } | null;
      if (!g) return;
      localStorage.removeItem(CHAVE);
      if (Date.now() - g.em < VALE_MS) navigate(`/cla/entrar/${g.codigo}`);
    } catch (e) { avisar.silencioso("Clã: link pendente", e); }
  }, [user, loading, pathname, navigate]);
  return null;
}
