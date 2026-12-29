#!/usr/bin/env python3
"""Generates the two VANT feedback sounds as WAV files for the iPhone's native side.

  python3 scripts/gerar-sons-vant.py        # rewrites ios/App/App/vant-venda.wav and vant-bloco.wav

They are ORIGINAL sounds, synthesised from the numbers below (plain sine / triangle partials with
a soft attack and an exponential decay). No sample, no recording, no third-party audio.
The same partials are played inside the app by src/shared/lib/feedback-venda.ts (Web Audio):
keep the two lists identical, so a sale sounds the same in the app and on the lock screen.

  vant-venda.wav  sale saved: a cash register, drawer clicks then one counter bell (1.11 s)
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
    (196.00, 0.0000, 0.080, 0.260, "triangle"),
    (2870.00, 0.0000, 0.055, 0.130, "sine"),
    (4130.00, 0.0015, 0.053, 0.121, "sine"),
    (5390.00, 0.0030, 0.051, 0.112, "sine"),
    (6710.00, 0.0045, 0.055, 0.103, "sine"),
    (7930.00, 0.0000, 0.053, 0.094, "sine"),
    (9170.00, 0.0015, 0.051, 0.084, "sine"),
    (3140.00, 0.0700, 0.050, 0.120, "sine"),
    (4560.00, 0.0715, 0.048, 0.112, "sine"),
    (5950.00, 0.0730, 0.046, 0.103, "sine"),
    (7350.00, 0.0745, 0.050, 0.095, "sine"),
    (8610.00, 0.0700, 0.048, 0.086, "sine"),
    (247.00, 0.1300, 0.070, 0.200, "triangle"),
    (3620.00, 0.1300, 0.050, 0.100, "sine"),
    (5210.00, 0.1315, 0.048, 0.093, "sine"),
    (6480.00, 0.1330, 0.046, 0.086, "sine"),
    (8240.00, 0.1345, 0.050, 0.079, "sine"),
    (1244.51, 0.1700, 0.940, 0.180, "sine"),
    (1258.00, 0.1700, 0.700, 0.070, "sine"),
    (3285.00, 0.1700, 0.900, 0.280, "sine"),
    (3297.00, 0.1700, 0.600, 0.100, "sine"),
    (6010.00, 0.1700, 0.620, 0.240, "sine"),
    (9680.00, 0.1700, 0.260, 0.080, "sine"),
    (622.25, 0.1700, 0.350, 0.070, "triangle"),
]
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
    # the sale is loud, to carry on the street (peak at -1 dBFS); the block-end sound stays at a
    # comfortable -6 dBFS. The phone's own volume rules both
    alvo = 0.89 if destino.name == "vant-venda.wav" else 0.5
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
