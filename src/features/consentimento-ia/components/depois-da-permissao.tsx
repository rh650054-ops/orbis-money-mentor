import type { ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { usePermissaoPendente } from "../hooks/use-permissao-pendente";

/** Wraps every window that opens by itself: it only mounts after the Terms and the AI permission were answered or closed. */
export function DepoisDaPermissao({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return usePermissaoPendente(user?.id) ? null : <>{children}</>;
}
