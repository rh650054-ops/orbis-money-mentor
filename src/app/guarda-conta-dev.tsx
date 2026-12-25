/* VANT Dev (the iPhone build for testing on Rick's device, 29/11/2026): only the homologation account
   may stay signed in, so a test never touches real results, ranking or prizes. Exists only when the
   build carries VITE_SOMENTE_CONTA (the ios-dev workflow); the store app never has it. */
import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";

import { contaPermitida, SOMENTE } from "./conta-dev";

export function GuardaContaDev() {
  const { user, signOut } = useAuth();
  const bloquear = !contaPermitida(user?.id);
  useEffect(() => {
    if (!bloquear) return;
    window.alert("VANT Dev: entre só com a conta de homologação (teste.sandbox.rick).");
    void signOut();
  }, [bloquear, signOut]);
  if (!SOMENTE) return null;
  return (
    <div className="fixed bottom-0 inset-x-0 z-[90] pointer-events-none text-center text-[10px] font-black tracking-[.12em] py-0.5"
      style={{ background: "rgba(245,184,0,.9)", color: "#141005", paddingBottom: "max(env(safe-area-inset-bottom), 2px)" }}>
      VANT DEV · CONTA DE HOMOLOGAÇÃO
    </div>
  );
}
