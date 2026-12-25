import { useCallback, useEffect, useRef, useState } from "react";
import { avisar } from "@/shared/lib/avisar";
import { buildOrbisUserContext } from "@/shared/lib/orbis-user-context";
import { abrirConversa, encerrarConversa, type ConversaAberta } from "../api/ao-vivo";
import { limpaLegenda, proximoQuadro, QUADRO_INICIAL, type EventoAoVivo, type Quadro } from "../lib/estado";

/** Quiet for this long = he put the phone away: the conversation ends by itself. */
const SILENCIO_MS = 60_000;
export type FimAoVivo = "ele" | "tempo" | "silencio" | "caiu" | "indisponivel" | "microfone";

interface Ligacao { pc: RTCPeerConnection; mic: MediaStream; aberta: ConversaAberta | null; usos: unknown[]; relogios: ReturnType<typeof setTimeout>[]; quieto: ReturnType<typeof setTimeout> | null }

const juntarIce = (pc: RTCPeerConnection): Promise<void> => new Promise((ok) => {
  if (pc.iceGatheringState === "complete") { ok(); return; }
  const prazo = setTimeout(ok, 1500); // what was gathered until here is enough: OpenAI has a public address
  pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(prazo); ok(); } });
});

/** Live conversation: the microphone stays open and OpenAI decides whose turn it is. */
export function useAoVivo(o: { userId: string | undefined; audio: React.RefObject<HTMLAudioElement | null>; aoTerminar: (motivo: FimAoVivo) => void }) {
  const [ligado, setLigado] = useState(false);
  const [quadro, setQuadro] = useState<Quadro>(QUADRO_INICIAL);
  const atual = useRef<Ligacao | null>(null);
  const terminar = useRef(o.aoTerminar);
  useEffect(() => { terminar.current = o.aoTerminar; });

  const desligar = useCallback((motivo: FimAoVivo) => {
    const l = atual.current;
    if (!l) return;
    atual.current = null;
    l.relogios.forEach(clearTimeout);
    if (l.quieto) clearTimeout(l.quieto);
    l.mic.getTracks().forEach((t) => t.stop());
    l.pc.close();
    if (o.audio.current) o.audio.current.srcObject = null;
    if (l.aberta) encerrarConversa(l.aberta, l.usos).catch((e) => avisar.erro("Mentor ao vivo: encerrar", e));
    setLigado(false);
    setQuadro(QUADRO_INICIAL);
    terminar.current(motivo);
  }, [o.audio]);

  const ligar = useCallback(async (feminina: boolean) => {
    if (atual.current || !o.userId) return;
    setLigado(true);
    setQuadro(QUADRO_INICIAL);
    let mic: MediaStream;
    try {
      // echo cancellation is what lets her keep listening while she speaks
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      avisar.erro("Mentor ao vivo: microfone", e);
      setLigado(false);
      terminar.current("microfone");
      return;
    }
    const pc = new RTCPeerConnection();
    const l: Ligacao = { pc, mic, aberta: null, usos: [], relogios: [], quieto: null };
    atual.current = l;
    const mexeu = () => { if (l.quieto) clearTimeout(l.quieto); l.quieto = setTimeout(() => desligar("silencio"), SILENCIO_MS); };
    try {
      pc.ontrack = (e) => {
        const a = o.audio.current;
        if (!a) return;
        a.srcObject = e.streams[0] ?? new MediaStream([e.track]);
        a.play().catch((err) => avisar.erro("Mentor ao vivo: tocar a voz", err));
      };
      pc.onconnectionstatechange = () => { if (pc.connectionState === "failed" && atual.current === l) desligar("caiu"); };
      mic.getAudioTracks().forEach((t) => { pc.addTrack(t, mic); t.onended = () => { if (atual.current === l) desligar("caiu"); }; });
      const canal = pc.createDataChannel("oai-events");
      canal.onmessage = (m) => {
        const ev = JSON.parse(String(m.data)) as EventoAoVivo;
        if (ev.type === "response.done" && ev.response?.usage) l.usos.push(ev.response.usage);
        if (/^(input_audio_buffer\.speech|output_audio_buffer\.)/.test(ev.type)) mexeu();
        setQuadro((q) => proximoQuadro(limpaLegenda(ev) ? { ...q, legenda: "" } : q, ev));
      };
      const contexto = buildOrbisUserContext(o.userId).catch(() => "");
      await pc.setLocalDescription(await pc.createOffer());
      await juntarIce(pc);
      const aberta = await abrirConversa(pc.localDescription?.sdp ?? "", await contexto, feminina);
      if (atual.current !== l) { // he closed while it was opening
        if (aberta) encerrarConversa(aberta, []).catch((e) => avisar.erro("Mentor ao vivo: encerrar", e));
        return;
      }
      if (!aberta) { desligar("indisponivel"); return; }
      l.aberta = aberta;
      await pc.setRemoteDescription({ type: "answer", sdp: aberta.sdp });
      l.relogios.push(setTimeout(() => desligar("tempo"), aberta.segundos * 1000));
      mexeu();
    } catch (e) {
      avisar.erro("Mentor ao vivo: ligar", e);
      if (atual.current === l) desligar("indisponivel");
    }
  }, [o.userId, o.audio, desligar]);

  // leaving the app: the microphone cannot stay open behind his back
  useEffect(() => {
    const saiu = () => { if (document.visibilityState === "hidden") desligar("ele"); };
    document.addEventListener("visibilitychange", saiu);
    return () => { document.removeEventListener("visibilitychange", saiu); desligar("ele"); };
  }, [desligar]);

  return { ligado, quadro, ligar, desligar };
}
