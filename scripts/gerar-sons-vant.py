#!/usr/bin/env python3
"""Generates the VANT block-end sound as a WAV file for the iPhone's native side.

10/12/2026: the SALE sound is no longer generated here. It is the file Rick chose and supplied for the
VANT ("dinheiro caindo na conta"), trimmed and made loud with ffmpeg:
  ffmpeg -i dinheiro-caindo-na-conta.mp3 -af "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.01,\
    areverse,silenceremove=start_periods=1:start_threshold=-60dB:start_silence=0.05,areverse" -ac 1 -ar 44100 aparado.wav
  ffmpeg -i aparado.wav -af "volume=10dB,alimiter=limit=0.89:attack=1:release=40:level=false" -ac 1 -ar 44100 \
    -c:a pcm_s16le ios/App/App/vant-venda.wav
  ffmpeg -i ios/App/App/vant-venda.wav -c:a libmp3lame -b:a 128k public/sons/vant-venda.mp3

  python3 scripts/gerar-sons-vant.py        # rewrites ios/App/App/vant-venda.wav and vant-bloco.wav

They are ORIGINAL sounds, synthesised from the numbers below (plain sine / triangle partials with
a soft attack and an exponential decay). No sample, no recording, no third-party audio.
The same partials are played inside the app by src/shared/lib/feedback-venda.ts (Web Audio):
keep the two lists identical, so a sale sounds the same in the app and on the lock screen.

  vant-venda.wav  sale saved: money landing in the account: two coin drops, each a short metallic clink
                  and a bright ring, the second bigger, with a little rattle (about 0.86 s)
  vant-bloco.wav  block over: three calm falling notes that settle (about 1.1 s)

Used by: the Live Activity alert of a sale confirmed from the lock screen, and the local
notification of the block's end (ios/App/VantQuickCompartilhado/QuickIntents.swift, QuickAviso).
"""
import math
import struct
import wave
from pathlib import Path

TAXA = 44_100
# (frequency Hz, start s, length s, peak gain, wave)
SOM_FIM_DO_BLOCO = [(783.99, 0.00, 0.50, 0.16, "triangle"), (659.25, 0.16, 0.50, 0.15, "triangle"),
                    (523.25, 0.32, 0.80, 0.16, "triangle"), (1046.50, 0.32, 0.60, 0.05, "sine")]
ATAQUE = 0.012
PISO = 0.0001


def onda(tipo: str, fase: float) -> float:
    if tipo == "triangle":
        return 2 / math.pi * math.asin(math.sin(fase))
    if tipo == "square":
        return 1.0 if math.sin(fase) >= 0 else -1.0
    return math.sin(fase)


def envelope(t: float, d: float, pico: float) -> float:
    """Exponential ramps, like Web Audio's exponentialRampToValueAtTime."""
    if t < 0 or t > d:
        return 0.0
    if t < ATAQUE:
        return PISO * (pico / PISO) ** (t / ATAQUE)
    return pico * (PISO / pico) ** ((t - ATAQUE) / (d - ATAQUE))


def gerar(parciais, destino: Path) -> None:
    fim = max(t + d for _, t, d, _, _ in parciais) + 0.03
    amostras = []
    for i in range(int(fim * TAXA)):
        t = i / TAXA
        amostras.append(sum(envelope(t - t0, d, p) * onda(tipo, 2 * math.pi * f * (t - t0)) for f, t0, d, p, tipo in parciais))
    # the sale is LOUD (Rick, 10/12: "tem que ser alto"): peak at -1 dBFS, the quieter parts lifted
    # by a soft limiter so the coins carry on the street; the block-end sound stays at -6 dBFS
    alvo = 0.89 if destino.name == "vant-venda.wav" else 0.5
    if destino.name == "vant-venda.wav":
        pico = max(abs(x) for x in amostras)
        amostras = [math.tanh(2.2 * x / pico) / math.tanh(2.2) for x in amostras]
    escala = alvo / max(abs(x) for x in amostras)
    with wave.open(str(destino), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(TAXA)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, x * escala)) * 32767)) for x in amostras))


if __name__ == "__main__":
    pasta = Path(__file__).resolve().parent.parent / "ios" / "App" / "App"
    gerar(SOM_FIM_DO_BLOCO, pasta / "vant-bloco.wav")
    print("ok: vant-bloco.wav")
