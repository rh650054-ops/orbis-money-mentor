/* What the live conversation screen shows, from the events OpenAI sends. Pure: tested without a phone. */
export type EstadoAoVivo = "ligando" | "ouvindo" | "voce" | "pensando" | "falando";

export interface Quadro { estado: EstadoAoVivo; legenda: string }
export const QUADRO_INICIAL: Quadro = { estado: "ligando", legenda: "" };

export interface EventoAoVivo { type: string; delta?: string; response?: { usage?: unknown; status?: string } }

export function proximoQuadro(q: Quadro, e: EventoAoVivo): Quadro {
  switch (e.type) {
    case "session.created": return { estado: "ouvindo", legenda: "" };
    // he started to speak: whatever she was saying stops here
    case "input_audio_buffer.speech_started": return { estado: "voce", legenda: "" };
    case "input_audio_buffer.speech_stopped": return { ...q, estado: "pensando" };
    case "response.output_audio_transcript.delta": return { ...q, legenda: q.legenda + (e.delta ?? "") };
    case "output_audio_buffer.started": return { ...q, estado: "falando" };
    case "output_audio_buffer.stopped":
    case "output_audio_buffer.cleared": return q.estado === "falando" ? { ...q, estado: "ouvindo" } : q;
    // an answer that failed must not leave the screen on "pensando"
    case "response.done": return e.response?.status === "completed" || q.estado !== "pensando" ? q : { ...q, estado: "ouvindo" };
    default: return q;
  }
}

/** A new answer starts with an empty caption. */
export const limpaLegenda = (e: EventoAoVivo): boolean => e.type === "response.created";
