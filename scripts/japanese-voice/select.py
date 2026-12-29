"""日本語の候補を配信用のMP3に整え、聞き取りと声の高さに合格したものから選ぶ。

使い方: python scripts/japanese-voice/select.py
すでに置かれている音声は変えない。作り直すときは、先にそのMP3を消す。
不合格が1つでもあれば終了コード1。
"""
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

import numpy as np
import parselmouth
import soundfile as sf
from faster_whisper import WhisperModel

ROOT = Path(__file__).resolve().parents[2]
WORK, OUT = ROOT / "review/japanese-voice/takes", ROOT / "dist/assets/audio/japanese"
VOICE_HZ, PITCH_RANGE = 309, 6  # 先生の声の標準の高さと、外れてよい幅（半音）
MAX_SECONDS = 2.2

# 音量と前後の無音は、英語の音声と同じ方法でそろえる。
source = (ROOT / "scripts/english-voice/select.py").read_text()
shared = {"np": np}
exec(source[source.index("RATE ="):source.index("def find_end")], shared)


def plain(text):
    return re.sub(r"[、。！？!?,.\s・…]", "", unicodedata.normalize("NFKC", text))


def heard(model, path):
    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-af", "adelay=200,apad=pad_dur=0.5", "-ar", "16000",
                          "-ac", "1", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    parts = list(model.transcribe(np.frombuffer(pcm, np.float32), language="ja", beam_size=5, temperature=0)[0])
    return "".join(p.text for p in parts), float(np.mean([p.avg_logprob for p in parts])) if parts else -9


words = json.loads((ROOT / "config/japanese-voice/list.json").read_text())
same = json.loads((ROOT / "config/japanese-voice/same.json").read_text())
model = WhisperModel("small", compute_type="int8")
OUT.mkdir(parents=True, exist_ok=True)
failed = []
for name, text in words.items():
    if (OUT / f"{name}.mp3").exists():
        continue
    best, notes = None, []
    accepted = {plain(t) for t in [text, *same.get(name, [])]}
    for take in sorted(WORK.glob(f"*/{name}.wav")):
        sound, rate = sf.read(take)
        sound = shared["master"](sound)
        wav, mp3 = take.with_suffix(".m.wav"), take.with_suffix(".mp3")
        sf.write(wav, sound, rate)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-map_metadata", "-1", "-b:a", "64k", mp3], check=True)
        said, sure = heard(model, mp3)
        pitch = parselmouth.Sound(str(wav)).to_pitch_ac(pitch_floor=110, pitch_ceiling=700).selected_array["frequency"]
        hz = float(np.median(pitch[pitch > 0])) if (pitch > 0).any() else 0
        off = abs(12 * np.log2(max(hz, 60) / VOICE_HZ))
        seconds = len(sound) / rate
        ok = plain(said) in accepted and off <= PITCH_RANGE and seconds <= MAX_SECONDS
        notes.append(f"{take.parent.name}:{said} {hz:.0f}Hz {seconds:.2f}秒 {sure:.2f}{'' if ok else ' ×'}")
        score = sure - off * .08
        if ok and (best is None or score > best[0]):
            best = (score, mp3)
    print(name, text, "|", " / ".join(notes), flush=True)
    if best:
        (OUT / f"{name}.mp3").write_bytes(best[1].read_bytes())
    else:
        failed.append(name)
print("不合格:", ",".join(failed) or "なし")
sys.exit(bool(failed))
