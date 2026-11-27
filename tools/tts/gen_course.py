"""Genera los audios del curso con CosyVoice3 (dentro de WSL, entorno conda `cosyvoice`).

Lee tools/content/out/tts-jobs.json (lo escribe `npm run content:build`) y produce media/audio/<hash>.ogg
(Opus mono 32 kbps). Solo genera lo que falta: el nombre del archivo ya incluye el hash del texto, la voz,
la velocidad y el perfil (docs/design/04-pipeline-contenido.md).

Uso:  python tools/tts/gen_course.py [--limit N]
"""
import argparse
import gc
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import soundfile as sf
import torch

ROOT = Path(__file__).resolve().parents[2]
JOBS = ROOT / "tools" / "content" / "out" / "tts-jobs.json"
COSY = Path.home() / "zouba-tts" / "CosyVoice"
sys.path.insert(0, str(COSY))
sys.path.insert(0, str(COSY / "third_party" / "Matcha-TTS"))
from cosyvoice.cli.cosyvoice import AutoModel  # noqa: E402

PROMPT_WAV = str(COSY / "asset" / "zero_shot_prompt.wav")
PROMPT_TEXT = "You are a helpful assistant.<|endofprompt|>希望你以后能够做的比我还好呦。"
VOICES = {"cv3_mujer": "Fun-CosyVoice3-0.5B"}


def to_ogg(wav_path: Path, out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = out_path.with_suffix(".tmp.ogg")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(wav_path), "-ac", "1", "-c:a", "libopus",
                    "-b:a", "32k", "-application", "voip", str(tmp)], check=True)
    tmp.replace(out_path)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0)
    args = ap.parse_args()
    jobs = json.loads(JOBS.read_text(encoding="utf-8"))
    todo = [j for j in jobs if not (ROOT / j["file"]).exists()]
    if args.limit:
        todo = todo[: args.limit]
    print(f"{len(jobs)} audios en total, {len(todo)} por generar", flush=True)
    if not todo:
        return
    by_voice = {}
    for j in todo:
        by_voice.setdefault(j["voice"], []).append(j)
    failed = []
    for voice, items in by_voice.items():
        model_dir = VOICES.get(voice)
        if not model_dir:
            print(f"!! voz desconocida {voice}: {len(items)} audios sin generar", flush=True)
            failed += items
            continue
        model = AutoModel(model_dir=str(COSY / "pretrained_models" / model_dir))
        with tempfile.TemporaryDirectory() as tmpdir:
            for n, j in enumerate(items, 1):
                t0 = time.time()
                try:
                    chunks = [o["tts_speech"] for o in model.inference_zero_shot(
                        j["text"], PROMPT_TEXT, PROMPT_WAV, stream=False, speed=float(j.get("speed", 1)))]
                    wav = torch.cat(chunks, dim=1).squeeze(0).cpu().numpy()
                    wav_path = Path(tmpdir) / "a.wav"
                    sf.write(str(wav_path), wav, model.sample_rate)
                    to_ogg(wav_path, ROOT / j["file"])
                    print(f"[{n}/{len(items)}] {time.time() - t0:4.1f}s {j['text']}", flush=True)
                except Exception as e:  # seguir con el resto
                    print(f"!! {j['file']}: {e!r}", flush=True)
                    failed.append(j)
        del model
        gc.collect()
        torch.cuda.empty_cache()
    print(f"Listo. Fallidos: {len(failed)}", flush=True)


if __name__ == "__main__":
    main()
