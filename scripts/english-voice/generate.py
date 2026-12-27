"""一覧にある言葉を、決めた声で読み上げた候補（WAV）を作る。

使い方: python scripts/english-voice/generate.py [--ids cat,dog] [--takes 3] [--first-take 1]
--ids を省くと、dist/assets/audio/english/ にまだ音声がない言葉だけを作る。
"""
import argparse
import json
from pathlib import Path

import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

ROOT = Path(__file__).resolve().parents[2]
CONFIG = ROOT / "config/english-voice"
WORK = ROOT / "review/english-voice"
BATCH = 16

args = argparse.ArgumentParser()
args.add_argument("--ids")
args.add_argument("--takes", type=int, default=3)
args.add_argument("--first-take", type=int, default=1)
args = args.parse_args()

voice = json.loads((CONFIG / "voice.json").read_text())
items = json.loads((CONFIG / "list.json").read_text())
if args.ids:
    wanted = args.ids.split(",")
    unknown = set(wanted) - {item["id"] for item in items}
    if unknown:
        raise SystemExit(f"一覧にありません: {sorted(unknown)}")
    items = [item for item in items if item["id"] in wanted]
else:
    items = [i for i in items if not (ROOT / f"dist/assets/audio/english/{i['id']}.mp3").exists()]
if not items:
    raise SystemExit("作る言葉はありません。")

model = Qwen3TTSModel.from_pretrained(
    voice["model"], revision=voice["revision"], device_map="cpu", dtype=torch.bfloat16)
prompt = model.create_voice_clone_prompt(
    ref_audio=str(ROOT / voice["reference"]), ref_text=voice["referenceText"])
for take in range(args.first_take, args.first_take + args.takes):
    folder = WORK / "takes" / str(take)
    folder.mkdir(parents=True, exist_ok=True)
    for start in range(0, len(items), BATCH):
        batch = items[start:start + BATCH]
        torch.manual_seed(take)
        # 長さの上限。1語に0.6〜1.2秒、長い文でも途中で切れない余裕を取る。
        limit = 40 + 2 * max(len(item["text"]) for item in batch)
        sounds, rate = model.generate_voice_clone(
            text=[item["text"] for item in batch], language=["English"] * len(batch),
            voice_clone_prompt=prompt, max_new_tokens=limit)
        for item, sound in zip(batch, sounds):
            sf.write(folder / f"{item['id']}.wav", sound, rate)
        print(f"take {take}: {start + len(batch)} / {len(items)}", flush=True)
