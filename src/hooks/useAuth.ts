import { useSyncExternalStore } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { avisar } from "@/shared/lib/avisar";
import { syncReferralWithAccount } from "@/shared/lib/origem-conta";

// ESTADO DE AUTH COMPARTILHADO (singleton de módulo).
// Antes, cada chamada de useAuth() criava seu PRÓPRIO useState + getSession() +
// onAuthStateChange — e o hook é usado em ~46 componentes. No boot isso disparava
// 46 consultas de sessão e cada componente resolvia a auth num frame diferente
// (o Layout já "logado" enquanto a página ainda estava "carregando"), causando
// piscadas e telas inconsistentes. Agora existe UMA assinatura e UM estado; todos
// os componentes leem o mesmo snapshot e mudam juntos, no mesmo render.

type AuthState = { user: User | null; session: Session | null; loading: boolean };

let state: AuthState = { user: null, session: null, loading: true };
const listeners = new Set<() => void>();

// origem do parceiro: sincroniza 1x por usuário logado nesta aba (ver checkout.ts)
let origemSincronizada: string | null = null;

function setState(next: AuthState) {
  state = next;
  const uid = next.user?.id ?? null;
  if (uid && origemSincronizada !== uid) {
    origemSincronizada = uid;
    void syncReferralWithAccount();
  }
  listeners.forEach((l) => l());
}

let started = false;
function ensureStarted() {
  if (started) return;
  started = true;
  supabase.auth.onAuthStateChange((_event, session) => {
    setState({ user: session?.user ?? null, session, loading: false });
  });
  supabase.auth.getSession().then(({ data: { session } }) => {
    setState({ user: session?.user ?? null, session, loading: false });
  });
}

function subscribe(listener: () => void) {
  ensureStarted();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): AuthState {
  return state;
}

/** An offline day still waiting to be sent (synced_at empty and something recorded). */
export function diaOfflinePendente(chave: string): boolean {
  try {
    const d = JSON.parse(localStorage.getItem(chave) || "null") as { synced_at?: string | null; sales?: unknown[]; approaches?: number } | null;
    return !!d && !d.synced_at && ((d.sales?.length ?? 0) > 0 || (d.approaches ?? 0) > 0);
  } catch { return true; }   // unreadable: keep it rather than risk a sale
}

const signOut = async () => {
  // Limpa o estado local do usuário antes de sair — senão a PRÓXIMA conta no
  // mesmo navegador "herda" flags (onboarding, tours, lembretes, cache) da
  // conta anterior. (As chaves já são por usuário, mas isso garante a limpeza.)
  try {
    Object.keys(localStorage).forEach((k) => {
      // 05/12 (build 46): an offline day not sent yet is a pending SALE, not a preference: it stays on the
      // phone (keyed by its account) and goes up when that account signs in again — never lost on sign-out
      if (k.startsWith("orbis_dia_offline_") && diaOfflinePendente(k)) return;
      if (k.startsWith("orbis_") || k.startsWith("last") || k.startsWith("vant_cache_")) localStorage.removeItem(k);
    });
  } catch (e) {
    avisar.silencioso("useAuth: limpar chaves locais no logout", e);
  }
  await supabase.auth.signOut();
};

export function useAuth() {
  const snap = useSyncExternalStore(subscribe, getSnapshot);
  return { user: snap.user, session: snap.session, loading: snap.loading, signOut };
}
