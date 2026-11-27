#!/usr/bin/env bash
# Prepara CosyVoice dentro de WSL2 (Ubuntu) para la prueba de voces de Zǒu ba.
# Uso (dentro de WSL):  bash setup_wsl.sh
# Todo se instala en ~/zouba-tts (fuera del repo, son varios GB).
set -euo pipefail

BASE="$HOME/zouba-tts"
mkdir -p "$BASE"
cd "$BASE"

echo "== 1/5 Paquetes del sistema =="
if command -v ffmpeg >/dev/null && command -v git-lfs >/dev/null && command -v sox >/dev/null; then
  echo "ya instalados"
else
  sudo apt-get update -y
  sudo apt-get install -y git git-lfs ffmpeg sox libsox-dev build-essential wget
fi

echo "== 2/5 Miniforge (conda) =="
if [ ! -d "$BASE/miniforge3" ]; then
  wget -q https://github.com/conda-forge/miniforge/releases/latest/download/Miniforge3-Linux-x86_64.sh -O miniforge.sh
  bash miniforge.sh -b -p "$BASE/miniforge3"
  rm miniforge.sh
fi
# shellcheck disable=SC1091
source "$BASE/miniforge3/etc/profile.d/conda.sh"

echo "== 3/5 Entorno Python 3.10 =="
if ! conda env list | grep -q '^cosyvoice '; then
  conda create -y -n cosyvoice python=3.10
fi
conda activate cosyvoice
conda install -y -c conda-forge pynini==2.1.5

echo "== 4/5 CosyVoice (código oficial) =="
if [ ! -d "$BASE/CosyVoice" ]; then
  git clone --recursive https://github.com/FunAudioLLM/CosyVoice.git
fi
cd "$BASE/CosyVoice"
git submodule update --init --recursive
# setuptools >= 81 ya no trae pkg_resources y openai-whisper==20231117 lo necesita para compilarse.
pip install "setuptools<81" wheel
pip install --no-build-isolation openai-whisper==20231117
pip install -r requirements.txt
pip install faster-whisper modelscope
# deepspeed (solo para entrenar) hace fallar el import de transformers si no hay CUDA_HOME.
pip uninstall -y deepspeed || true

# Normalizador de texto (números, fechas…). Desde HuggingFace: el de ModelScope da 403 sin cuenta.
if ! python -c "import ttsfrd" 2>/dev/null; then
  python -c "from huggingface_hub import snapshot_download; snapshot_download('FunAudioLLM/CosyVoice-ttsfrd', local_dir='pretrained_models/CosyVoice-ttsfrd')"
  (cd pretrained_models/CosyVoice-ttsfrd && python -m zipfile -e resource.zip . \
    && pip install ttsfrd_dependency-0.1-py3-none-any.whl ttsfrd-0.4.2-cp310-cp310-linux_x86_64.whl)
fi

echo "== 5/5 Comprobación de GPU =="
python -c "import torch; print('torch', torch.__version__, 'cuda', torch.cuda.is_available(), torch.cuda.get_device_name(0) if torch.cuda.is_available() else '-')"
echo "Listo. Los modelos se descargan en el siguiente paso."
