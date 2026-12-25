import { supabase } from "@/integrations/supabase/client";

export interface ConversaAberta { sdp: string; chamada: string; conversa: string; segundos: number }

/** Opens the conversation on the server. null = not available for this account or limit reached: the caller uses the button mode. */
export async function abrirConversa(sdp: string, context: string, feminina: boolean): Promise<ConversaAberta | null> {
  const { data, error } = await supabase.functions.invoke("mentor-ao-vivo", { body: { sdp, context, voz_sexo: feminina ? "f" : "m" } });
  if (error) throw error;
  const d = data as (Partial<ConversaAberta> & { liberado?: boolean }) | null;
  return d?.liberado && d.sdp && d.conversa ? { sdp: d.sdp, chamada: d.chamada ?? "", conversa: d.conversa, segundos: Number(d.segundos) || 60 } : null;
}

/** Hangs up and tells the server what was really spent. */
export async function encerrarConversa(c: Pick<ConversaAberta, "conversa" | "chamada">, usos: unknown[]): Promise<void> {
  const { error } = await supabase.functions.invoke("mentor-ao-vivo", { body: { fim: c.conversa, chamada: c.chamada, usos } });
  if (error) throw error;
}
