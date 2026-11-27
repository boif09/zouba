"""Transcribe cada audio generado con faster-whisper y lo compara con el texto esperado.

Uso (WSL, entorno `cosyvoice`): python /mnt/c/.../zouba/spike/tts/check.py
Salida: spike/tts/out/check.json (CER por clip y transcripción).
Ojo: Whisper "corrige" por contexto, así que un polifónico mal leído puede pasar desapercibido.
"""
import json
import re
from pathlib import Path

from faster_whisper import WhisperModel

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
phrases = {p["id"]: p for p in json.loads((HERE / "phrases.json").read_text(encoding="utf-8"))}

DIGITS = dict(zip("0123456789", "零一二三四五六七八九"))


def norm(s: str) -> str:
    s = re.sub(r"[\s，。？！、,.?!:;：；“”\"'·…]", "", s)
    s = "".join(DIGITS.get(c, c) for c in s)  # 1208 vs 一二零八: comparamos sin distinguir
    return s.replace("幺", "一").replace("儿", "")


def cer(ref: str, hyp: str) -> float:
    r, h = norm(ref), norm(hyp)
    d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            cur = d[j]
            d[j] = min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1]))
            prev = cur
    return round(d[len(h)] / max(len(r), 1), 3)


# En CPU: el ctranslate2 actual pide cuDNN 9 / cuBLAS 12 sueltos, que el PyTorch cu121 de CosyVoice no trae.
model = WhisperModel("large-v3-turbo", device="cpu", compute_type="int8", cpu_threads=8)
report = {}
for voice_dir in sorted(p for p in OUT.iterdir() if p.is_dir()):
    rows = {}
    for wav in sorted(voice_dir.glob("*.wav")):
        pid = wav.stem
        ref = phrases.get(pid.rstrip("h"), {}).get("zh", "")
        segs, _ = model.transcribe(str(wav), language="zh", beam_size=5,
                                   initial_prompt="以下是普通话的句子，使用简体中文。")
        hyp = "".join(s.text for s in segs).strip()
        rows[pid] = {"ref": ref, "hyp": hyp, "cer": cer(ref, hyp)}
        flag = "  " if rows[pid]["cer"] == 0 else "!!"
        print(f"{flag} {voice_dir.name:11s} {pid:5s} CER={rows[pid]['cer']:.3f}  {hyp}", flush=True)
    report[voice_dir.name] = rows

(OUT / "check.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print("Listo:", OUT / "check.json")
