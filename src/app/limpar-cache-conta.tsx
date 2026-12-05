/* 05/12 (build 46, P1-5): one account's data never shows for another on a shared phone. When the
   signed-in account changes (sign-out, or another account signs in), every cached server answer of
   React Query is dropped — some keys are not per account (e.g. the active mission), and a stale answer
   could flash the previous account's numbers until it refetched. */
import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";

export function LimparCacheAoTrocarConta() {
  const { user, loading } = useAuth();
  const qc = useQueryClient();
  const anterior = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (loading) return;
    const atual = user?.id ?? null;
    if (anterior.current !== undefined && anterior.current !== atual) qc.clear();
    anterior.current = atual;
  }, [user?.id, loading, qc]);
  return null;
}
