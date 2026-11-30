"""Alinea una ilustración de Nano Banana con la plantilla de su carácter.

Nano Banana a veces encoge o desplaza el carácter. La app superpone los trazos exactos
(`<id>-trazos.png`) sobre el dibujo, así que ambos deben coincidir. Este script busca el zoom y el
desplazamiento que mejor encajan la tinta oscura del dibujo con la plantilla y guarda la imagen corregida.

  content/img/hanzi/originales/<id>.webp   tal como sale de Nano Banana (se conserva)
  content/img/hanzi/<id>.webp              versión alineada que usa la app

Uso:  python tools/img/alinear.py ren mu xiu …    (sin argumentos: todas las de originales/)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "content" / "img" / "hanzi" / "originales"
OUT = ROOT / "content" / "img" / "hanzi"
TPL = ROOT / "content" / "img" / "plantillas"
N = 192          # resolución de trabajo
INK = 90         # luminancia por debajo de la cual un píxel cuenta como tinta
MIN_GAIN = 0.08  # solo se corrige si el encaje mejora claramente (si no, lo mueven otros detalles oscuros)


def masks(name):
    img = Image.open(SRC / f"{name}.webp").convert("RGB")
    ink = np.asarray(img.convert("L").resize((N, N), Image.BILINEAR)) < INK
    tpl = np.asarray(Image.open(TPL / f"{name}-trazos.png").split()[3].resize((N, N), Image.BILINEAR)) > 128
    return img, ink, tpl


def warp(mask, s, dx, dy):
    """Escala `s` respecto al centro y desplaza (dx, dy) en píxeles de trabajo."""
    c = (N - 1) / 2
    ys, xs = np.mgrid[0:N, 0:N]
    sx = np.rint((xs - c - dx) / s + c).astype(int)
    sy = np.rint((ys - c - dy) / s + c).astype(int)
    ok = (sx >= 0) & (sx < N) & (sy >= 0) & (sy < N)
    out = np.zeros_like(mask)
    out[ok] = mask[sy[ok], sx[ok]]
    return out


def f1(a, b):
    inter = np.logical_and(a, b).sum()
    return 2 * inter / max(1, a.sum() + b.sum())


def search(ink, tpl):
    best = (f1(ink, tpl), 1.0, 0, 0)
    for scales, shifts in ((np.arange(0.8, 1.81, 0.05), range(-40, 41, 4)), (None, None)):
        if scales is None:  # refinamiento alrededor del mejor
            _, s0, x0, y0 = best
            scales, shifts_x, shifts_y = np.arange(s0 - 0.04, s0 + 0.05, 0.01), range(x0 - 4, x0 + 5), range(y0 - 4, y0 + 5)
        else:
            shifts_x = shifts_y = shifts
        for s in scales:
            for dx in shifts_x:
                for dy in shifts_y:
                    score = f1(warp(ink, s, dx, dy), tpl)
                    if score > best[0]:
                        best = (score, float(s), dx, dy)
    return best


def apply(img, s, dx, dy):
    W = img.width
    k = W / N
    paper = img.getpixel((8, 8))
    big = img.resize((round(W * s), round(W * s)), Image.LANCZOS)
    canvas = Image.new("RGB", (W, W), paper)
    off = (round((W - big.width) / 2 + dx * k), round((W - big.height) / 2 + dy * k))
    canvas.paste(big, off)
    return canvas


def main():
    names = sys.argv[1:] or sorted(p.stem for p in SRC.glob("*.webp"))
    for name in names:
        img, ink, tpl = masks(name)
        before = f1(ink, tpl)
        score, s, dx, dy = search(ink, tpl)
        moved = score - before >= MIN_GAIN
        out = apply(img, s, dx, dy) if moved else img
        out.save(OUT / f"{name}.webp", quality=90)
        print(f"{name:6} encaje {before:.2f} -> {score:.2f}  zoom {s:.2f}  desplaz. ({dx * img.width / N:+.0f}, {dy * img.width / N:+.0f}) px"
              + ("" if moved else "  (sin cambios)"))


if __name__ == "__main__":
    main()
