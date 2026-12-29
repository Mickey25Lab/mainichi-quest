"""日本語の意味を、先生の声で読み上げた候補（WAV）を作る。

使い方: python scripts/japanese-voice/generate.py [--ids cat,dog] [--takes 1] [--first-take 1]
--ids を省くと、dist/assets/audio/japanese/ にまだ音声がない言葉だけを作る。
"""
import argparse
import json
from pathlib import Path

import soundfile as sf
import torch
from huggingface_hub import snapshot_download
from qwen_tts import Qwen3TTSModel

ROOT = Path(__file__).resolve().parents[2]
WORK, OUT = ROOT / "review/japanese-voice/takes", ROOT / "dist/assets/audio/japanese"
REFERENCE_TEXT = "こんにちは！今日も一緒に、英語で遊ぼうね。お腹すいた？うん、ちょっとだけ。よくできました！"
BATCH = 4  # float32で約10GBのメモリを使う。大きくすると足りなくなる

args = argparse.ArgumentParser()
args.add_argument("--ids")
args.add_argument("--takes", type=int, default=1)
args.add_argument("--first-take", type=int, default=1)
args = args.parse_args()

words = json.loads((ROOT / "config/japanese-voice/list.json").read_text())
ids = args.ids.split(",") if args.ids else [i for i in words if not (OUT / f"{i}.mp3").exists()]
voice = json.loads((ROOT / "config/english-voice/voice.json").read_text())
model = Qwen3TTSModel.from_pretrained(
    snapshot_download(repo_id=voice["model"], revision=voice["revision"]), device_map="cpu",
    dtype=torch.float32)  # bfloat16は、対応していないCPUではとても遅い
prompt = model.create_voice_clone_prompt(
    ref_audio=str(ROOT / "asset-source/japanese-voice/voice-teacher.wav"), ref_text=REFERENCE_TEXT)
for take in range(args.first_take, args.first_take + args.takes):
    folder = WORK / str(take)
    folder.mkdir(parents=True, exist_ok=True)
    for start in range(0, len(ids), BATCH):
        batch = ids[start:start + BATCH]
        torch.manual_seed(take)
        sounds, rate = model.generate_voice_clone(
            text=[words[i] for i in batch], language=["Japanese"] * len(batch),
            voice_clone_prompt=prompt, max_new_tokens=30)
        for name, sound in zip(batch, sounds):
            sf.write(folder / f"{name}.wav", sound, rate)
        print(f"take {take}: {start + len(batch)} / {len(ids)}", flush=True)
