"""Exporta las ilustraciones alineadas al tamaño que usa la app.

  content/img/hanzi/<id>.webp              ilustración alineada (1024 px, sale de alinear.py)
  content/img/plantillas/<id>-trazos.png   trazos exactos del carácter (1024 px, fondo transparente)
        ↓
  content/img/app/<id>.webp                ilustración a 640 px
  content/img/app/<id>-trazos.webp         trazos a 640 px, con transparencia

`npm run content:build` copia content/img/app a public/content/img con el hash en el nombre.

Uso:  python tools/img/exportar.py ren mu …    (sin argumentos: todas las de content/img/hanzi/)
"""
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "content" / "img" / "hanzi"
TPL = ROOT / "content" / "img" / "plantillas"
OUT = ROOT / "content" / "img" / "app"
SIZE = 640


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    names = sys.argv[1:] or sorted(p.stem for p in SRC.glob("*.webp"))
    for name in names:
        draw = Image.open(SRC / f"{name}.webp").convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)
        draw.save(OUT / f"{name}.webp", quality=82, method=6)
        strokes = Image.open(TPL / f"{name}-trazos.png").convert("RGBA").resize((SIZE, SIZE), Image.LANCZOS)
        strokes.save(OUT / f"{name}-trazos.webp", quality=90, alpha_quality=100, method=6)
        sizes = [(OUT / f).stat().st_size // 1024 for f in (f"{name}.webp", f"{name}-trazos.webp")]
        print(f"{name:6} dibujo {sizes[0]} KB · trazos {sizes[1]} KB")


if __name__ == "__main__":
    main()
