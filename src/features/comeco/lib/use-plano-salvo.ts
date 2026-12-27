/* The plan the person saved: daily goal, monthly goal and hour, from the account. */
import { useQuery } from "@tanstack/react-query";
import { carregarPlano } from "@/shared/onboarding/plano";
import { comecoKeys } from "../api/use-comeco";

export function usePlanoSalvo(userId: string | undefined) {
  return useQuery({ queryKey: comecoKeys.list({ q: "plano", userId }), enabled: !!userId, retry: 1, queryFn: () => carregarPlano(userId ?? "") });
}
