#!/usr/bin/env python3
"""Generates the two VANT feedback sounds as WAV files for the iPhone's native side.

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
SOM_VENDA = [
    (620.00, 0.000, 0.060, 0.140, "triangle"),
    (3310.00, 0.000, 0.035, 0.070, "sine"),
    (4470.00, 0.003, 0.030, 0.060, "sine"),
    (5870.00, 0.005, 0.030, 0.050, "sine"),
    (7420.00, 0.002, 0.025, 0.040, "sine"),
    (8890.00, 0.006, 0.020, 0.030, "sine"),
    (2349.32, 0.010, 0.380, 0.200, "sine"),
    (5450.42, 0.010, 0.220, 0.070, "sine"),
    (8457.55, 0.010, 0.120, 0.030, "sine"),
    (740.00, 0.300, 0.070, 0.180, "triangle"),
    (3520.00, 0.300, 0.035, 0.090, "sine"),
    (4690.00, 0.303, 0.030, 0.080, "sine"),
    (6130.00, 0.305, 0.030, 0.060, "sine"),
    (7860.00, 0.302, 0.025, 0.050, "sine"),
    (9310.00, 0.306, 0.020, 0.036, "sine"),
    (2793.83, 0.310, 0.550, 0.260, "sine"),
    (6481.69, 0.310, 0.320, 0.090, "sine"),
    (10057.79, 0.310, 0.160, 0.036, "sine"),
    (4186.01, 0.400, 0.050, 0.060, "sine"),
    (5274.04, 0.430, 0.040, 0.040, "sine"),
]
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
    gerar(SOM_VENDA, pasta / "vant-venda.wav")
    gerar(SOM_FIM_DO_BLOCO, pasta / "vant-bloco.wav")
    print("ok:", ", ".join(p.name for p in sorted(pasta.glob("vant-*.wav"))))
