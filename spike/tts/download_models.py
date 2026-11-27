"""Descarga los modelos de la prueba desde HuggingFace (dentro de WSL, desde ~/zouba-tts/CosyVoice)."""
from huggingface_hub import snapshot_download

snapshot_download("FunAudioLLM/Fun-CosyVoice3-0.5B-2512", local_dir="pretrained_models/Fun-CosyVoice3-0.5B")
snapshot_download("FunAudioLLM/CosyVoice-300M-SFT", local_dir="pretrained_models/CosyVoice-300M-SFT")
print("modelos descargados")
