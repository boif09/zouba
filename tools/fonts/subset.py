"""Genera las fuentes autoalojadas de la app en public/fonts (estilo A, docs/design/07 §5).

- Baloo 2 (títulos), Nunito (texto) y Noto Sans (pinyin): latín + latín extendido (tonos del pinyin).
- Noto Serif SC (caracteres chinos): completa pesa decenas de MB, así que se recorta a los caracteres
  que usa el curso (content/src y la interfaz). Fontsource la reparte en trozos por rango Unicode;
  se recorta cada trozo útil y se declara con su unicode-range, así el navegador baja solo lo que necesita.

Las fuentes vienen de los paquetes @fontsource (licencia OFL), instalados como devDependencies.
Hay que volver a ejecutarlo cuando el contenido añada caracteres nuevos (lo comprueba test/content.test.js).

Uso:  python tools/fonts/subset.py      (requiere: pip install fonttools brotli)
"""
import json
import re
import shutil
from pathlib import Path

from fontTools import subset

ROOT = Path(__file__).resolve().parents[2]
FS = ROOT / "node_modules" / "@fontsource"
OUT = ROOT / "public" / "fonts"
HAN_WEIGHT = 900
LATIN = {"baloo-2": ("Baloo 2", [700, 800]), "nunito": ("Nunito", [600, 700, 800])}
PINYIN = ("noto-sans", 800)  # Noto Sans tiene todas las vocales con tono del pinyin
LATIN_SUBSETS = ("latin", "latin-ext")

FACE = re.compile(r"@font-face\s*{(.*?)}", re.S)


def needed_chars():
    """Caracteres CJK (hanzi y puntuación de ancho completo) del contenido y de la interfaz."""
    chars = set()
    files = list((ROOT / "content" / "src").glob("*.json")) + list((ROOT / "public").glob("*.html"))
    files += list((ROOT / "public" / "js").rglob("*.js")) + list((ROOT / "shared").glob("*.js"))
    for f in files:
        for c in f.read_text(encoding="utf-8"):
            if 0x2E80 <= ord(c) <= 0x9FFF or 0xF900 <= ord(c) <= 0xFAFF or 0xFF00 <= ord(c) <= 0xFFEF:
                chars.add(c)
    return chars


def parse_range(text):
    cps = set()
    for part in text.split(","):
        part = part.strip().removeprefix("U+").removeprefix("u+")
        if "-" in part:
            a, b = part.split("-")
            cps.update(range(int(a, 16), int(b, 16) + 1))
        elif "?" in part:
            cps.update(range(int(part.replace("?", "0"), 16), int(part.replace("?", "f"), 16) + 1))
        else:
            cps.add(int(part, 16))
    return cps


def faces(css_path):
    for body in FACE.findall(css_path.read_text(encoding="utf-8")):
        src = re.search(r"url\(\./files/([^)]+\.woff2)\)", body).group(1)
        rng = re.search(r"unicode-range:\s*([^;]+);", body)
        yield src, (rng.group(1) if rng else None)


def face(family, weight, file, urange):
    return (f"@font-face {{\n  font-family: '{family}';\n  font-style: normal;\n  font-display: swap;\n"
            f"  font-weight: {weight};\n  src: url(./{file}) format('woff2');\n  unicode-range: {urange};\n}}\n")


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    css = ["/* Generado por tools/fonts/subset.py: no editar a mano. Fuentes OFL de @fontsource. */\n"]

    for pkg, (family, weights) in LATIN.items():
        for w in weights:
            for src, urange in faces(FS / pkg / f"{w}.css"):
                if not any(src == f"{pkg}-{s}-{w}-normal.woff2" for s in LATIN_SUBSETS):
                    continue
                shutil.copy(FS / pkg / "files" / src, OUT / src)
                css.append(face(family, w, src, urange))

    # Pinyin: Nunito no tiene todas las vocales con tono (ǐ ǒ ǚ…); Noto Sans sí. Familia propia.
    pkg, w = PINYIN
    for src, urange in faces(FS / pkg / f"{w}.css"):
        if src in (f"{pkg}-{s}-{w}-normal.woff2" for s in LATIN_SUBSETS):
            out = src.replace(f"{pkg}-", "pinyin-")
            shutil.copy(FS / pkg / "files" / src, OUT / out)
            css.append(face("Zouba Pinyin", w, out, urange))

    chars = needed_chars()
    cps = {ord(c) for c in chars}
    covered = set()
    for i, (src, urange) in enumerate(faces(FS / "noto-serif-sc" / f"{HAN_WEIGHT}.css")):
        use = sorted(cps & parse_range(urange))
        if not use:
            continue
        out = f"noto-serif-sc-{HAN_WEIGHT}-{i:03d}.woff2"
        opts = subset.Options()
        opts.flavor = "woff2"
        opts.layout_features = ["*"]
        font = subset.load_font(str(FS / "noto-serif-sc" / "files" / src), opts)
        sub = subset.Subsetter(opts)
        sub.populate(unicodes=use)
        sub.subset(font)
        subset.save_font(font, str(OUT / out), opts)
        covered.update(use)
        css.append(face("Noto Serif SC", HAN_WEIGHT, out, ",".join(f"U+{c:x}" for c in use)))

    (OUT / "fonts.css").write_text("\n".join(css), encoding="utf-8", newline="\n")
    (OUT / "chars.json").write_text(json.dumps("".join(sorted(chr(c) for c in covered)), ensure_ascii=False) + "\n",
                                    encoding="utf-8", newline="\n")
    missing = cps - covered
    total = sum(f.stat().st_size for f in OUT.glob("*.woff2")) // 1024
    print(f"fuentes: {len(list(OUT.glob('*.woff2')))} archivos, {total} KB · hanzi: {len(covered)}"
          + (f" · SIN FUENTE: {''.join(chr(c) for c in sorted(missing))}" if missing else ""))


if __name__ == "__main__":
    main()
