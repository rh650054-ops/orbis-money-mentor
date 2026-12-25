import { describe, expect, it } from "vitest";
import {
  CUSTO_RESERVADO_USD, custoAoVivo, instrucoesAoVivo, MODELO_AO_VIVO, segundosLiberados, SEGUNDOS_POR_CONVERSA, SEGUNDOS_POR_MES, sessaoAoVivo, somarUso, TETO_MES_USD, USO_ZERO,
} from "../../../supabase/functions/_shared/mentor-ao-vivo";

describe("mentor ao vivo: limites, custo e sessão", () => {
  it("para no limite do vendedor e no teto do app", () => {
    expect(segundosLiberados({ usadosDele: 0, gastoDoApp: 0 })).toBe(SEGUNDOS_POR_CONVERSA);
    expect(segundosLiberados({ usadosDele: SEGUNDOS_POR_MES - 100, gastoDoApp: 0 })).toBe(100);
    expect(segundosLiberados({ usadosDele: SEGUNDOS_POR_MES, gastoDoApp: 0 })).toBe(0);
    expect(segundosLiberados({ usadosDele: 0, gastoDoApp: TETO_MES_USD - CUSTO_RESERVADO_USD / 2 })).toBe(0);
  });
  it("custo bate com o uso medido no teste real de 25/12", () => {
    const uso = [
      { input_token_details: { text_tokens: 951, audio_tokens: 51, cached_tokens_details: { text_tokens: 0, audio_tokens: 0 } }, output_token_details: { text_tokens: 93, audio_tokens: 194 } },
      { input_token_details: { text_tokens: 996, audio_tokens: 94, cached_tokens_details: { text_tokens: 0, audio_tokens: 0 } }, output_token_details: { text_tokens: 55, audio_tokens: 128 } },
    ].reduce(somarUso, USO_ZERO);
    expect(custoAoVivo(uso)).toBeCloseTo(0.0094134, 6);
    expect(custoAoVivo(somarUso(USO_ZERO, null))).toBe(0);
    expect(custoAoVivo(somarUso(USO_ZERO, { output_token_details: { audio_tokens: -5 } }))).toBe(0);
  });
  it("cala quando ele fala, responde sozinha e nunca usa um modelo que sai do ar", () => {
    const s = sessaoAoVivo({ instrucoes: "x", feminina: true });
    expect(s.audio.input.turn_detection).toMatchObject({ create_response: true, interrupt_response: true });
    expect(s.audio.output.voice).toBe("coral");
    expect(["gpt-realtime", "gpt-realtime-mini", "gpt-4o-realtime", "gpt-4o-mini-realtime", "gpt-realtime-2"]).not.toContain(MODELO_AO_VIVO);
  });
  it("sem dado do vendedor, manda não citar número", () => {
    expect(instrucoesAoVivo("", "")).toContain("Não cite números dele");
    expect(instrucoesAoVivo("DADOS REAIS: 10", "nota")).toContain("nota");
  });
});
