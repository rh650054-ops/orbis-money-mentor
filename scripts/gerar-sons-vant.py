#!/usr/bin/env python3
"""Generates the block-end sound as a WAV file for the iPhone's native side.

  python3 scripts/gerar-sons-vant.py        # rewrites ios/App/App/vant-bloco.wav

It is an ORIGINAL sound, synthesised from the numbers below (plain sine / triangle partials with
a soft attack and an exponential decay). No sample, no recording, no third-party audio.
The same partials are played inside the app by src/shared/lib/feedback-venda.ts (Web Audio):
keep the two lists identical, so the block end sounds the same in the app and in the notification.

  vant-bloco.wav  block over: three calm falling notes that settle (about 1.1 s)

The sale sound (vant-venda.wav) is a recording since 29/12/2026: see src/shared/lib/som-de-venda-dados.ts.

Used by: the local notification of the block's end (ios/App/VantQuickCompartilhado/QuickIntents.swift, QuickAviso).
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
    # a comfortable level for a notification sound (the phone's own volume rules): peak at -6 dBFS
    escala = 0.5 / max(abs(x) for x in amostras)
    with wave.open(str(destino), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(TAXA)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, x * escala)) * 32767)) for x in amostras))


if __name__ == "__main__":
    pasta = Path(__file__).resolve().parent.parent / "ios" / "App" / "App"
    gerar(SOM_FIM_DO_BLOCO, pasta / "vant-bloco.wav")
    print("ok: vant-bloco.wav")
