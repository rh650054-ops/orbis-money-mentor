/* Who may use the iPhone app: the same rule as the site (./PaywallGate), without the site-only screens. */
import { useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useTrialStatus } from "@/hooks/useTrialStatus";
import { useSubscription } from "@/hooks/useSubscription";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import TrialExpiredModal from "@/components/TrialExpiredModal";

/** Screens open even without an active plan: the account, signing in, the plans and the legal texts. */
export const LIVRES = [
  "/auth", "/planos", "/termos", "/privacidade", "/force-password-change", "/forgot-password", "/reset-password",
  "/profile", "/my-account", "/settings", "/offline",
];

export default function PaywallGate() {
  const { user, loading } = useAuth();
  const { trialStatus, loading: trialLoading } = useTrialStatus(user?.id);
  const { status, loading: subLoading } = useSubscription(user?.id);
  const { whitelisted } = useAdminAccess(user?.id);
  const { pathname } = useLocation();

  if (loading || trialLoading || subLoading || !user) return null;
  const bloqueado = trialStatus.isExpired && !status.subscribed && !whitelisted && !LIVRES.includes(pathname);
  return bloqueado ? <TrialExpiredModal isOpen /> : null;
}
