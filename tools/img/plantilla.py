"""Plantillas para ilustrar caracteres con Nano Banana (docs/design/07 §3).

Para cada carácter genera, con la misma geometría (cuadrado, carácter centrado y del mismo tamaño):
  content/img/plantillas/<nombre>.png         carácter negro sobre papel crema: la que se sube a Nano Banana
  content/img/plantillas/<nombre>-trazos.png  solo los trazos sobre fondo transparente: la que superpone la app

Uso:  python tools/img/plantilla.py 人=ren 木=mu 休=xiu
Requiere Pillow y la fuente Microsoft YaHei (Windows).
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "content" / "img" / "plantillas"
SIZE = 1024
GLYPH = 720                       # tamaño de la fuente: el carácter ocupa ~70 % del lado
PAPER = (243, 234, 216, 255)      # crema del estilo «tinta y acuarela»
INK = (43, 38, 34, 255)
FONT = "C:/Windows/Fonts/msyhbd.ttc"


def render(char: str, background) -> Image.Image:
    img = Image.new("RGBA", (SIZE, SIZE), background)
    font = ImageFont.truetype(FONT, GLYPH)
    # Centrado por la caja de la fuente (no por la del dibujo) para que todos compartan la misma rejilla.
    ImageDraw.Draw(img).text((SIZE / 2, SIZE / 2), char, font=font, fill=INK, anchor="mm")
    return img


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for arg in sys.argv[1:]:
        char, name = arg.split("=", 1)
        render(char, PAPER).convert("RGB").save(OUT / f"{name}.png")
        render(char, (0, 0, 0, 0)).save(OUT / f"{name}-trazos.png")
        print(f"{char} -> {name}.png, {name}-trazos.png")


if __name__ == "__main__":
    main()
