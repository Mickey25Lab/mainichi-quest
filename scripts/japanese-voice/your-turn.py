"""「えいごで おはなし」で、答える番を知らせる「ピコン」の音を作る（MQ-194）。録音や素材は使わず、計算だけで作る。

使い方: /tmp/voice-check/bin/python scripts/japanese-voice/your-turn.py
"""
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf

OUT = Path(__file__).resolve().parents[2] / "dist/assets/audio/talk/your-turn.mp3"
RATE = 24000
PEAK = .22  # アプリでは english-voice.js が2.8倍にする。声より少し控えめに聞こえる大きさ
time = np.arange(int(RATE * .62)) / RATE


def bell(hz, start, fade, volume):
    """start 秒に鳴り始め、fade 秒の速さで消える、鈴のような音。"""
    t = np.maximum(time - start, 0)
    body = sum(level * np.sin(2 * np.pi * hz * n * t) * np.exp(-t / soft)
               for n, level, soft in [(1, 1, 9), (2, .25, .06), (3, .08, .03)])
    return volume * body * np.minimum(t / .004, 1) * np.exp(-t / fade)


sound = bell(1046.5, .03, .05, .8) + bell(1568, .12, .13, 1)
sound *= np.minimum((time[-1] - time) / .05, 1)
sound *= PEAK / np.abs(sound).max()
with tempfile.TemporaryDirectory() as folder:
    sf.write(f"{folder}/a.wav", sound, RATE)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{folder}/a.wav", "-map_metadata", "-1", "-b:a", "64k", OUT], check=True)
print(OUT)
