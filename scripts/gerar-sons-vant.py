#!/usr/bin/env python3
"""Generates the two VANT feedback sounds as WAV files for the iPhone's native side.

  python3 scripts/gerar-sons-vant.py        # rewrites ios/App/App/vant-venda.wav and vant-bloco.wav

They are ORIGINAL sounds, synthesised from the numbers below (plain sine / triangle partials with
a soft attack and an exponential decay; a very short square click for the register). No sample, no recording, no third-party audio.
The same partials are played inside the app by src/shared/lib/feedback-venda.ts (Web Audio):
keep the two lists identical, so a sale sounds the same in the app and on the lock screen.

  vant-venda.wav  sale saved: an original "cha-ching": a register click and two metallic strikes (0.5 s)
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
SOM_VENDA = [(1567.98, 0.00, 0.04, 0.06, "triangle"), (2400.00, 0.00, 0.025, 0.03, "square"), (1046.50, 0.05, 0.20, 0.05, "triangle"),
             (2093.00, 0.05, 0.42, 0.14, "sine"), (3139.50, 0.05, 0.34, 0.07, "sine"), (5023.20, 0.05, 0.25, 0.04, "sine"),
             (2637.02, 0.12, 0.38, 0.10, "sine"), (6328.85, 0.12, 0.18, 0.025, "sine")]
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
    # a comfortable level for a notification sound (the phone's own volume rules): peak at -6 dBFS
    escala = 0.5 / max(abs(x) for x in amostras)
    with wave.open(str(destino), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(TAXA)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, x * escala)) * 32767)) for x in amostras))


if __name__ == "__main__":
    pasta = Path(__file__).resolve().parent.parent / "ios" / "App" / "App"
    gerar(SOM_VENDA, pasta / "vant-venda.wav")
    gerar(SOM_FIM_DO_BLOCO, pasta / "vant-bloco.wav")
    print("ok:", ", ".join(p.name for p in sorted(pasta.glob("vant-*.wav"))))
