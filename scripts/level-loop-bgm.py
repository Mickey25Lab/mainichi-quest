#!/usr/bin/env python3
"""ループBGMの原本から、途中の盛り上がりを曲の出だしの大きさまで抑えたWAVを作る（MQ-156）。

使い方: python3 scripts/level-loop-bgm.py 原本.wav 出力.wav
出力を scripts/encode-loop-bgm.sh に渡してMP3にする。numpy と ffmpeg が必要。
曲の終わりと始まりを輪のようにつないで計算するので、繰り返しのつなぎ目で音量が跳ねない。
"""
import subprocess
import sys
import wave

import numpy as np

OPENING = (1, 7)  # 大きさの基準にする出だし（秒）。Kimiが「途中まではいい」と感じた範囲
WINDOW = 3  # 大きさをならす幅（秒）。拍の強弱は残し、ゆっくりした盛り上がりだけを抑える

probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries",
                        "stream=sample_rate,channels", "-of", "csv=p=0", sys.argv[1]], capture_output=True, check=True)
rate, channels = map(int, probe.stdout.split(b","))
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", sys.argv[1], "-f", "f32le", "-"], capture_output=True, check=True).stdout
sound = np.frombuffer(raw, "<f4").reshape(-1, channels).astype(float)

n = len(sound)
spectrum = np.fft.rfft(sound, axis=0)
freq = np.fft.rfftfreq(n, 1 / rate)
# 低い音は大きさのわりに聞こえにくいので、軽くしてから測る。
heard = np.fft.irfft(spectrum * (freq / np.hypot(freq, 200))[:, None], n, axis=0)


def smooth(values):
    """前後 WINDOW 秒の範囲を、輪のようにつないで平均する。"""
    size = int(WINDOW * rate)
    kernel = np.zeros(n)
    kernel[:size] = np.hanning(size)
    kernel = np.roll(kernel / kernel.sum(), -(size // 2))
    return np.fft.irfft(np.fft.rfft(values) * np.fft.rfft(kernel), n)


power = np.maximum(smooth((heard ** 2).mean(axis=1)), 1e-9)
opening = power[int(OPENING[0] * rate):int(OPENING[1] * rate)].mean()
gain = smooth(np.minimum(1, np.sqrt(opening / power)))
with wave.open(sys.argv[2], "wb") as target:
    target.setnchannels(channels)
    target.setsampwidth(2)
    target.setframerate(rate)
    target.writeframes(np.round(np.clip(sound * gain[:, None], -1, 1) * 32767).astype("<i2").tobytes())
print("最大で %.1f dB 抑えた" % (-20 * np.log10(gain.min())))
