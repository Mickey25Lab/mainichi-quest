"""一覧にある言葉を、決めた声で読み上げた候補（WAV）を作る。

使い方: python scripts/english-voice/generate.py [--ids cat,im-great-boy] [--takes 3] [--first-take 1]
--ids を省くと、dist/assets/audio/english/ にまだ音声がない言葉だけを作る。
見本と違う人の声に聞こえる候補は、保存せずに捨てる。
"""
import argparse

import soundfile as sf
import torch
from huggingface_hub import snapshot_download
from huggingface_hub.errors import LocalEntryNotFoundError
from qwen_tts import Qwen3TTSModel

from recordings import OUT, ROOT, WORK, recordings, settings
from voice_check import MARGIN, VoiceCheck

BATCH = 16

args = argparse.ArgumentParser()
args.add_argument("--ids")
args.add_argument("--takes", type=int, default=3)
args.add_argument("--first-take", type=int, default=1)
args = args.parse_args()

items = recordings()
if args.ids:
    wanted = args.ids.split(",")
    unknown = set(wanted) - {item["id"] for item in items}
    if unknown:
        raise SystemExit(f"一覧にありません: {sorted(unknown)}")
    items = [item for item in items if item["id"] in wanted]
else:
    items = [i for i in items if not (OUT / f"{i['id']}.mp3").exists()]
if not items:
    raise SystemExit("作る言葉はありません。")

# 取り込み済みなら配布元に問い合わせない。起動のたびに問い合わせると、回数制限（429）に当たる。
source = {"repo_id": settings["model"], "revision": settings["revision"]}
try:
    model_folder = snapshot_download(**source, local_files_only=True)
except LocalEntryNotFoundError:
    model_folder = snapshot_download(**source)
model = Qwen3TTSModel.from_pretrained(model_folder, device_map="cpu", dtype=torch.bfloat16)
check = VoiceCheck(model)
for name, voice in settings["voices"].items():
    mine = [item for item in items if item["voice"] == name]
    if not mine:
        continue
    prompt = model.create_voice_clone_prompt(
        ref_audio=str(ROOT / voice["reference"]), ref_text=settings["referenceText"])
    for take in range(args.first_take, args.first_take + args.takes):
        folder = WORK / "takes" / str(take)
        folder.mkdir(parents=True, exist_ok=True)
        for start in range(0, len(mine), BATCH):
            batch = mine[start:start + BATCH]
            torch.manual_seed(take)
            # 長さの上限。1語に0.6〜1.2秒、長い文でも途中で切れない余裕を取る。
            limit = 40 + 2 * max(len(item["text"]) for item in batch)
            sounds, rate = model.generate_voice_clone(
                text=[item["text"] for item in batch], language=["English"] * len(batch),
                voice_clone_prompt=prompt, max_new_tokens=limit)
            for item, sound in zip(batch, sounds):
                margin = check.margin(sound, name)
                if margin < MARGIN:
                    print(f"× {item['id']} 候補{take}: 違う人の声に聞こえる（{margin:+.2f}）", flush=True)
                    (folder / f"{item['id']}.wav").unlink(missing_ok=True)
                    continue
                sf.write(folder / f"{item['id']}.wav", sound, rate)
            print(f"{name} take {take}: {start + len(batch)} / {len(mine)}", flush=True)
