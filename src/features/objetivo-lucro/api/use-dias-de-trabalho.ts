/* The weekdays the seller set in his planning (profiles.working_days), read for the mission's
   default schedule when he has little sales history (08/12). */
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/shared/api";
import { objetivoLucroKeys } from "./use-objetivo-lucro";

const schema = z.object({ working_days: z.array(z.string()).nullable().catch(null) }).nullable();

export function useDiasDeTrabalho(ativo: boolean) {
  return useQuery({
    queryKey: objetivoLucroKeys.detail("dias-de-trabalho"),
    enabled: ativo,
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return null;
      const { data, error } = await supabase.from("profiles").select("working_days").eq("user_id", auth.user.id).maybeSingle();
      if (error) throw error;
      return schema.parse(data)?.working_days ?? null;
    },
  });
}
