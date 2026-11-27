"""Genera las frases de prueba con varias voces de CosyVoice (dentro de WSL).

Uso (desde ~/zouba-tts/CosyVoice, con el entorno conda `cosyvoice` activo):
    python /mnt/c/.../zouba/spike/tts/gen.py

Carga los modelos de uno en uno para no pasar de los 6 GB de la GTX 1660 Ti.
Salida: spike/tts/out/<voz>/<id>.wav + spike/tts/out/gen_meta.json
"""
import faulthandler
import gc
import json
import os
import sys
import time
from pathlib import Path

import soundfile as sf
import torch

faulthandler.enable()

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
COSY = Path.home() / "zouba-tts" / "CosyVoice"
sys.path.insert(0, str(COSY))
sys.path.insert(0, str(COSY / "third_party" / "Matcha-TTS"))
from cosyvoice.cli.cosyvoice import AutoModel  # noqa: E402

PROMPT_WAV = str(COSY / "asset" / "zero_shot_prompt.wav")
PROMPT_TEXT = "希望你以后能够做的比我还好呦。"
CV3_PREFIX = "You are a helpful assistant.<|endofprompt|>"

phrases = json.loads((HERE / "phrases.json").read_text(encoding="utf-8"))
if os.environ.get("LIMIT"):
    phrases = phrases[: int(os.environ["LIMIT"])]
# Variantes con pinyin forzado (sintaxis de CosyVoice3: el carácter se sustituye por [inicial][final]).
hinted = {
    "p01": "银[h][áng]在哪儿？",
    "p02": "这样[x][íng]不[x][íng]？",
    "p06": "我借的书已经[h][uán]了。",
    "p13": "我[d][ěi]走了，他跑得很快。",
}


def run_voice(name, model_dir, synth):
    print(f"\n== {name}: cargando {model_dir}", flush=True)
    t0 = time.time()
    model = AutoModel(model_dir=str(COSY / "pretrained_models" / model_dir))
    print(f"   cargado en {time.time() - t0:.1f}s · VRAM {torch.cuda.memory_allocated() / 2**30:.2f} GB", flush=True)
    outdir = OUT / name
    outdir.mkdir(parents=True, exist_ok=True)
    stats = {"model": model_dir, "items": {}}
    if hasattr(model, "list_available_spks"):
        stats["speakers"] = model.list_available_spks()
    for p in phrases + [{"id": k + "h", "zh": v} for k, v in (hinted.items() if name.startswith("cv3") else [])]:
        t1 = time.time()
        chunks = [out["tts_speech"] for out in synth(model, p["zh"])]
        wav = torch.cat(chunks, dim=1)
        sf.write(str(outdir / f"{p['id']}.wav"), wav.squeeze(0).cpu().numpy(), model.sample_rate)
        dur = wav.shape[1] / model.sample_rate
        el = time.time() - t1
        stats["items"][p["id"]] = {"seconds": round(dur, 2), "gen_seconds": round(el, 2)}
        print(f"   {p['id']} {dur:5.2f}s audio en {el:5.2f}s · {p['zh']}", flush=True)
    stats["peak_vram_gb"] = round(torch.cuda.max_memory_allocated() / 2**30, 2)
    del model
    gc.collect()
    torch.cuda.empty_cache()
    torch.cuda.reset_peak_memory_stats()
    return stats


voices = {
    "cv3_mujer": ("Fun-CosyVoice3-0.5B", lambda m, t: m.inference_zero_shot(
        t, CV3_PREFIX + PROMPT_TEXT, PROMPT_WAV, stream=False)),
    "sft_mujer": ("CosyVoice-300M-SFT", lambda m, t: m.inference_sft(t, "中文女", stream=False)),
    "sft_hombre": ("CosyVoice-300M-SFT", lambda m, t: m.inference_sft(t, "中文男", stream=False)),
}

only = sys.argv[1:]  # opcional: nombres de voces a generar
meta = {}
for name, (model_dir, synth) in voices.items():
    if only and name not in only:
        continue
    try:
        meta[name] = run_voice(name, model_dir, synth)
    except Exception as e:  # seguir con las demás voces
        print(f"!! {name} falló: {e!r}", flush=True)
        meta[name] = {"error": repr(e)}
        gc.collect()
        torch.cuda.empty_cache()

OUT.mkdir(exist_ok=True)
(OUT / "gen_meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
print("\nListo:", OUT)
