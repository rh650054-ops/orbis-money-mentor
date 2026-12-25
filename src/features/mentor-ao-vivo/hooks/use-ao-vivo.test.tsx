import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAoVivo } from "./use-ao-vivo";

const abrir = vi.fn(), encerrar = vi.fn(() => Promise.resolve());
vi.mock("../api/ao-vivo", () => ({ abrirConversa: (...a: unknown[]) => abrir(...a), encerrarConversa: (...a: unknown[]) => encerrar(...(a as [])) }));
vi.mock("@/shared/lib/orbis-user-context", () => ({ buildOrbisUserContext: () => Promise.resolve("CTX") }));
vi.mock("@/shared/lib/avisar", () => ({ avisar: { erro: vi.fn(), usuario: vi.fn(), silencioso: vi.fn() } }));

let canal: { onmessage: ((m: { data: string }) => void) | null };
const parar = vi.fn();
class PcFalso {
  iceGatheringState = "complete"; connectionState = "new"; localDescription = { sdp: "v=0 oferta" };
  ontrack = null; onconnectionstatechange = null;
  addTrack = vi.fn(); close = vi.fn(); addEventListener = vi.fn();
  createDataChannel() { canal = { onmessage: null }; return canal; }
  createOffer() { return Promise.resolve({}); }
  setLocalDescription() { return Promise.resolve(); }
  setRemoteDescription() { return Promise.resolve(); }
}
const montar = () => {
  const aoTerminar = vi.fn();
  const audio = { current: { srcObject: null, play: () => Promise.resolve() } as unknown as HTMLAudioElement };
  return { aoTerminar, ...renderHook(() => useAoVivo({ userId: "u1", audio, aoTerminar })) };
};
const evento = (e: object) => act(() => { canal.onmessage?.({ data: JSON.stringify(e) }); });

describe("useAoVivo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("RTCPeerConnection", PcFalso);
    const faixa = { stop: parar, onended: null };
    vi.stubGlobal("navigator", { ...navigator, mediaDevices: { getUserMedia: () => Promise.resolve({ getTracks: () => [faixa], getAudioTracks: () => [faixa] }) } });
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("conversa: segue os eventos, solta o microfone no fim e manda o gasto pro servidor", async () => {
    abrir.mockResolvedValue({ sdp: "v=0", chamada: "rtc_1", conversa: "c1", segundos: 300 });
    const { result, aoTerminar } = montar();
    await act(() => result.current.ligar(true));
    expect(abrir).toHaveBeenCalledWith("v=0 oferta", "CTX", true);
    evento({ type: "session.created" });
    expect(result.current.quadro.estado).toBe("ouvindo");
    evento({ type: "response.done", response: { status: "completed", usage: { a: 1 } } });
    act(() => { result.current.desligar("ele"); });
    expect(parar).toHaveBeenCalled();
    expect(encerrar).toHaveBeenCalledWith(expect.objectContaining({ conversa: "c1", chamada: "rtc_1" }), [{ a: 1 }]);
    expect(aoTerminar).toHaveBeenCalledWith("ele");
    expect(result.current.ligado).toBe(false);
  });

  it("conta sem a conversa ao vivo: solta o microfone e avisa pra usar o modo de botão", async () => {
    abrir.mockResolvedValue(null);
    const { result, aoTerminar } = montar();
    await act(() => result.current.ligar(false));
    await waitFor(() => expect(aoTerminar).toHaveBeenCalledWith("indisponivel"));
    expect(parar).toHaveBeenCalled();
    expect(encerrar).not.toHaveBeenCalled();
  });
});
