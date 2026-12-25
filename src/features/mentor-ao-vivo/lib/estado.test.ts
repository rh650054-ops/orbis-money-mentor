import { describe, expect, it } from "vitest";
import { proximoQuadro, QUADRO_INICIAL, type EventoAoVivo, type Quadro } from "./estado";

const seguir = (tipos: (string | EventoAoVivo)[], de: Quadro = QUADRO_INICIAL) =>
  tipos.map((t) => (typeof t === "string" ? { type: t } : t)).reduce(proximoQuadro, de);

describe("conversa ao vivo: a tela segue a conversa", () => {
  it("pergunta, resposta e volta a ouvir sozinha", () => {
    expect(seguir(["session.created"]).estado).toBe("ouvindo");
    const falando = seguir(["session.created", "input_audio_buffer.speech_started", "input_audio_buffer.speech_stopped", { type: "response.output_audio_transcript.delta", delta: "Faltam 250." }, "output_audio_buffer.started"]);
    expect(falando).toEqual({ estado: "falando", legenda: "Faltam 250." });
    expect(seguir([{ type: "response.done", response: { status: "completed" } }, "output_audio_buffer.stopped"], falando).estado).toBe("ouvindo");
  });
  it("ele fala por cima: ela cala e a tela passa pra ele", () => {
    const q = seguir(["session.created", "output_audio_buffer.started", "input_audio_buffer.speech_started", { type: "response.done", response: { status: "cancelled" } }, "output_audio_buffer.cleared"]);
    expect(q).toEqual({ estado: "voce", legenda: "" });
  });
  it("resposta que falhou não deixa a tela presa em pensando", () => {
    expect(seguir(["session.created", "input_audio_buffer.speech_stopped", { type: "response.done", response: { status: "failed" } }]).estado).toBe("ouvindo");
  });
});
