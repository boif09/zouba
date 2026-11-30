"""Recorta a Aloy (la mascota) del fondo magenta de Nano Banana y la deja lista para la app.

  content/img/mascota/originales/<pose>.webp   tal como sale de Nano Banana (fondo magenta liso)
        ↓
  public/img/aloy-<pose>.webp                  fondo transparente, recortada y a 480 px de alto como mucho

El fondo se quita por «croma»: cuanto más magenta es un píxel (rojo y azul altos, verde bajo), más
transparente queda. Los bordes se «desmezclan» del magenta para que no quede un halo rosa. La sombra
del suelo (un magenta más oscuro) también desaparece.

Uso:  python tools/img/mascota.py          (todas las poses de originales/)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "content" / "img" / "mascota" / "originales"
OUT = ROOT / "public" / "img"
MAX_H = 480
LOW, HIGH = 45, 115  # «magentez» (min(R, B) − G): por debajo es Aloy, por encima es fondo


def key(img):
    a = np.asarray(img.convert("RGB")).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    corners = np.concatenate([a[:8, :8].reshape(-1, 3), a[:8, -8:].reshape(-1, 3), a[-8:, :8].reshape(-1, 3), a[-8:, -8:].reshape(-1, 3)])
    bg = corners.mean(axis=0)
    m = np.minimum(r, b) - g
    alpha = 1 - np.clip((m - LOW) / (HIGH - LOW), 0, 1)
    # Desmezcla del fondo en los bordes semitransparentes: c = (c_obs − (1 − α)·fondo) / α
    safe = np.maximum(alpha, 1e-3)[..., None]
    rgb = np.clip((a - (1 - alpha[..., None]) * bg) / safe, 0, 255)
    # Restos de rosa en el borde: el verde manda sobre rojo y azul si el píxel era casi fondo.
    edge = (alpha < 0.98)[..., None]
    rgb = np.where(edge, np.minimum(rgb, np.maximum(rgb[..., 1:2] + 60, rgb.min(axis=-1, keepdims=True) + 90)), rgb)
    out = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    names = sys.argv[1:] or sorted(p.stem for p in SRC.glob("*.webp"))
    for name in names:
        cut = key(Image.open(SRC / f"{name}.webp"))
        box = cut.split()[3].point(lambda v: 255 if v > 24 else 0).getbbox()
        cut = cut.crop(box)
        pad = round(max(cut.size) * 0.04)
        canvas = Image.new("RGBA", (cut.width + 2 * pad, cut.height + 2 * pad), (0, 0, 0, 0))
        canvas.paste(cut, (pad, pad))
        if canvas.height > MAX_H:
            canvas = canvas.resize((round(canvas.width * MAX_H / canvas.height), MAX_H), Image.LANCZOS)
        canvas.save(OUT / f"aloy-{name}.webp", quality=88, alpha_quality=95, method=6)
        print(f"{name:10} {canvas.size[0]}×{canvas.size[1]}  {(OUT / f'aloy-{name}.webp').stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
