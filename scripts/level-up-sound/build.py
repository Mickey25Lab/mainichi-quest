#!/usr/bin/env python3
"""レベルアップの音を作る（MQ-184）。溜めて、一瞬だまって、はじける、オーケストラの短い曲。

使い方: python3 scripts/level-up-sound/build.py dist/assets/audio/level-up.mp3
必要なもの: apt の fluidsynth と fluid-soundfont-gm（FluidR3、MITライセンス）、ffmpeg、pip の numpy と mido。
曲はこのファイルの中の楽譜だけ。ほかの曲や録音は使っていない。
拍は画面の動き（dist/styles.css のレベルアップ画面）に合わせてある。動きの時刻を変えたら、ここも変えて作り直す。
"""
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import mido
import numpy as np

RATE = 44100
LENGTH = 9.9
HUSH = 4.28  # 溜めが止まる
HIT = 4.5  # 新しい姿が、光の中から出る
TITLE = 5.3  # 称号
NUMBER = 5.8  # レベルのエンブレム
SOUNDFONT = "/usr/share/sounds/sf2/FluidR3_GM.sf2"
# 楽器の番号（General MIDI）
TIMPANI, TREMOLO, STRINGS, CHOIR = 47, 44, 48, 52
TRUMPET, TROMBONE, TUBA, HORN, BRASS, TAIKO, BELL, GLOCKENSPIEL, HARP = 56, 57, 58, 60, 61, 116, 14, 9, 46

notes = {}  # 楽器ごとの (始まり, 長さ, 高さ, 強さ)
swells = {}  # 楽器ごとの、だんだん大きくする区間


def play(instrument, at, length, pitches, strength):
    for pitch in pitches if isinstance(pitches, (list, tuple)) else [pitches]:
        notes.setdefault(instrument, []).append((at, length, pitch, strength))


# 1. 溜め。低い一発から、和音が3段のぼり、太鼓と弦の刻みがだんだん細かくなる。
play(TIMPANI, 0, 1, 36, 115)
play(TAIKO, 0, 1, [36, 43], 110)
play("drums", 0, 1, 35, 110)
play(TUBA, 0, 1.7, 36, 95)
for at, end, low, chord in [(0, 1.7, 36, [60, 63, 67]), (1.7, 2.9, 41, [60, 65, 68]), (2.9, HUSH, 43, [62, 67, 71])]:
    play(TREMOLO, at, end - at, chord + [chord[0] + 12], 100)
    play(TROMBONE, at, end - at, [low, low + 12], 92)
    play(HORN, at, end - at, [low + 12, chord[1]], 100)
play(TRUMPET, 2.9, HUSH - 2.9, [67, 74], 96)
swells[TREMOLO] = swells[TROMBONE] = swells[HORN] = swells[TRUMPET] = (0, HUSH, 45, 122)
at, step, count = .4, .3, 0
scale = [60, 63, 67, 72, 63, 67, 72, 75, 65, 68, 72, 77, 67, 71, 74, 79]
while at < HUSH - .03:
    rise = at / HUSH
    play(STRINGS, at, step * .8, scale[count % 16], 60 + int(55 * rise))
    play(TAIKO, at, .3, 38 + count % 3 * 3, 45 + int(75 * rise))
    if at > 2.6:
        play(TIMPANI, at, .2, 43, 40 + int(75 * rise))
    at, step, count = at + step, max(.06, step * .94), count + 1
for index in range(22):  # 小太鼓の連打
    play("drums", 3.3 + index * .044, .05, 38, 25 + index * 4)

# 2. はじける。変イ長調、変ロ長調、ハ長調と、画面の3つの動きに合わせて1段ずつのぼる。
for at, end, root, chord, high in [(HIT, TITLE - .04, 32, [60, 63, 68], 75), (TITLE, NUMBER - .04, 34, [62, 65, 70], 77), (NUMBER, 8.4, 36, [64, 67, 72], 79)]:
    last = at == NUMBER
    play("drums", at, 2, [35, 49] + ([57] if at != TITLE else []), 122)
    play(TIMPANI, at, 1, root + 12, 125)
    play(TAIKO, at, 1, [36, 43], 125)
    play(TUBA, at, end - at, root, 118)
    play(TROMBONE, at, end - at, [root + 12, root + 19], 116)
    play(BRASS, at, end - at, chord, 118)
    play(HORN, at, end - at, [chord[0], chord[2]], 118)
    play(STRINGS, at, end - at, [root + 12] + chord + [note + 12 for note in chord], 112)
    play(CHOIR, at, end - at, chord + [chord[0] + 12], 118)
    if not last:
        play(TRUMPET, at, end - at - .26, [high, high - 12], 120)
# 旋律のつなぎ「タタ・ターン」
play(TRUMPET, 5.06, .1, [75, 63], 108)
play(TRUMPET, 5.18, .1, [75, 63], 114)
play(TRUMPET, 5.56, .1, [77, 65], 112)
play(TRUMPET, 5.68, .1, [77, 65], 118)
play(TRUMPET, NUMBER, .42, [79, 67], 122)
play(TRUMPET, 6.25, .13, [79, 67], 116)
play(TRUMPET, 6.4, 2, [84, 72, 76], 125)
play("drums", 6.4, 2, [49, 35], 105)
play(TIMPANI, 6.4, 1, 48, 118)
play(BELL, HIT, 2, 68, 90)
play(BELL, NUMBER, 2.5, [72, 79], 105)
for index, pitch in enumerate([72, 76, 79, 84, 88, 91, 96, 91, 96, 100, 103, 108]):  # きらめき
    play(GLOCKENSPIEL, 6.4 + index * .07, .6, pitch, 92 - index * 3)
for index, pitch in enumerate([56, 60, 63, 68, 72, 75, 80, 84, 87, 92]):  # はじける時のハープ
    play(HARP, HIT + index * .028, .8, pitch, 100)


def render(instrument, folder):
    """1つの楽器を音にする。"""
    drums, channel = instrument == "drums", 9 if instrument == "drums" else 0
    track = mido.MidiTrack()
    events = [(0, 0, mido.Message("program_change", channel=channel, program=48 if drums else instrument))]
    for start, length, pitch, strength in notes[instrument]:
        events += [(start, 2, mido.Message("note_on", channel=channel, note=pitch, velocity=min(127, strength))),
                   (start + length, 1, mido.Message("note_off", channel=channel, note=pitch))]
    if instrument in swells:
        start, end, low, high = swells[instrument]
        events += [(start + (end - start) * step / 40, 0, mido.Message("control_change", channel=channel, control=11, value=round(low + (high - low) * (step / 40) ** 1.6))) for step in range(41)]
        events.append((HUSH + .1, 0, mido.Message("control_change", channel=channel, control=11, value=127)))
    before = 0
    for start, _, message in sorted(events, key=lambda event: event[:2]):
        tick = round(start * 1000)
        track.append(message.copy(time=tick - before))
        before = tick
    song = mido.MidiFile(ticks_per_beat=500)  # 120拍なので、1目盛りが1ミリ秒
    song.tracks.append(track)
    midi, out = folder / f"{instrument}.mid", folder / f"{instrument}.wav"
    song.save(midi)
    subprocess.run(["fluidsynth", "-ni", "-q", "-g", "0.5", "-R", "0", "-C", "0", "-r", str(RATE), "-F", str(out), SOUNDFONT, str(midi)], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    with wave.open(str(out)) as file:
        sound = np.frombuffer(file.readframes(file.getnframes()), "<i2").reshape(-1, 2) / 32768
    fixed = np.zeros((round(LENGTH * RATE), 2))
    fixed[:min(len(sound), len(fixed))] = sound[:len(fixed)]
    return fixed


VOLUME = {TIMPANI: 1.1, TAIKO: 1.1, "drums": 1, TREMOLO: .9, STRINGS: .75, CHOIR: .9, TRUMPET: 1, TROMBONE: .9, TUBA: .9, HORN: .9, BRASS: .8, BELL: .5, GLOCKENSPIEL: .5, HARP: .6}
with tempfile.TemporaryDirectory() as folder:
    dry = sum(render(instrument, Path(folder)) * VOLUME[instrument] for instrument in notes)

# 3. 楽器では出せない音。吸いこむ風、体にひびく低い音。
time = np.arange(len(dry)) / RATE
random = np.random.default_rng(184)
noise = random.normal(size=len(time))


def band(sound, low, high):
    spectrum, freq = np.fft.rfft(sound), np.fft.rfftfreq(len(sound), 1 / RATE)
    return np.fft.irfft(spectrum / (1 + (low / np.maximum(freq, 1)) ** 4) / (1 + (freq / high) ** 4), len(sound))


wind = np.where(time < HIT - .03, np.clip((time - 1.6) / (HIT - 1.63), 0, 1) ** 3, 0)
dry += ((band(noise, 1500, 9000) * wind * .28) + (band(noise, 250, 1200) * wind * .2))[:, None]
for at, volume in [(HIT, .85), (TITLE, .4), (NUMBER, .7)]:
    since = np.maximum(time - at, 0)
    hz = 38 + 70 * np.exp(-since * 9)
    dry += (np.sin(2 * np.pi * np.cumsum(hz) / RATE) * np.exp(-since * 3.2) * (time >= at) * volume * .5)[:, None]

# 4. 大きなホールのひびき。溜めの直後の一瞬は、ひびきも細くして静けさを作る。
size = round(2.2 * RATE)
fade = np.exp(-np.arange(size) / RATE * 3.1)
points = len(dry) + size
wet = np.zeros_like(dry)
for side in (0, 1):
    room = band(random.normal(size=size), 200, 6000) * fade
    room /= np.sqrt((room ** 2).sum())
    wet[:, side] = np.fft.irfft(np.fft.rfft(dry[:, side], points) * np.fft.rfft(room, points), points)[:len(dry)]
gate = np.interp(time, [0, HUSH, HUSH + .1, HIT - .005, HIT, LENGTH], [1, 1, .25, .25, 1, 1])
sound = (dry + wet * .38) * gate[:, None]
sound *= np.interp(time, [0, 8.4, LENGTH - .02, LENGTH], [1, 1, .0, 0])[:, None]

# 5. 頭だけをやわらかく押さえて、いちばん大きい所を -1dB にする。
sound /= np.percentile(np.abs(sound), 99.9)
sound = np.tanh(sound * .9)
sound *= 10 ** (-1 / 20) / np.abs(sound).max()
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", "160k", sys.argv[1]],
               input=sound.astype("<f4").tobytes(), check=True)
