"""候補を配信用のMP3に整え、別のAIに聞き取らせて、合格したものから選ぶ。

使い方: python scripts/english-voice/select.py
合格した言葉だけを dist/assets/audio/english/ に置き、確認ページを
review/english-voice/index.html に作る。1つでも不合格があれば終了コード1。
すでに置かれている音声は変えない。作り直すときは、先にそのMP3を消す。
"""
import base64
import html
import json
import re
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf
from faster_whisper import WhisperModel

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "dist/assets/audio/english"
WORK = ROOT / "review/english-voice"
RATE = 24000
FRAME = 120  # 5ミリ秒
CLEAR_END_DB = -23  # 語尾の p・t・k の強さ。「2 はっきり」（Kimi決定、2026-12-28）


def master(sound):
    """低いノイズを除き、前後の無音をそろえ、音量をそろえる。"""
    spectrum = np.fft.rfft(sound)
    freq = np.fft.rfftfreq(len(sound), 1 / RATE)
    sound = np.fft.irfft(spectrum * np.clip((freq - 50) / 40, 0, 1), len(sound))
    level = np.sqrt(np.convolve(sound ** 2, np.ones(480) / 480, "same"))
    voiced = np.where(level > level.max() * .006)[0]
    sound = sound[max(0, voiced[0] - 1440):voiced[-1] + 2400].copy()
    sound[:120] *= np.linspace(0, 1, 120)
    tail = min(960, len(sound))
    sound[-tail:] *= np.linspace(1, 0, tail)
    loud = sound[np.abs(sound) > .02 * np.abs(sound).max()]
    sound *= 10 ** (-17 / 20) / np.sqrt((loud ** 2).mean())
    return limit(sound)


def limit(sound):
    peak = np.abs(sound) > .6
    sound[peak] = np.sign(sound[peak]) * (.6 + .29 * np.tanh((np.abs(sound[peak]) - .6) / .29))
    return sound


def find_end(sound):
    """語尾の破裂音を探し、(直前で最も静かな位置, 最大の強さ, 音の量) を返す。なければNone。"""
    level = np.array([20 * np.log10(np.sqrt((sound[i:i + FRAME] ** 2).mean()) + 1e-6)
                      for i in range(0, len(sound) - FRAME, FRAME)])
    end = np.where(level > -58)[0][-1]
    quiet = [i for i in range(max(1, end - 50), end)
             if level[i + 1:end + 1].max() - level[i] >= 10 and level[max(0, i - 60):i].max() - level[i] >= 15]
    if not quiet:
        return None
    start = min(quiet, key=lambda i: level[i])
    burst = level[start:end + 1]
    return start * FRAME, burst.max(), 10 * np.log10((10 ** (burst / 10)).sum())


def clear_end(sound):
    """日本の子どもが聞き落としやすい語尾の p・t・k だけを大きくする。(音, 元の音の量) を返す。"""
    found = find_end(sound)
    if found is None:
        return None, None
    start, peak, amount = found
    gain = np.zeros(len(sound))
    gain[start:] = max(0, CLEAR_END_DB - peak)
    ramp = min(FRAME * 2, len(sound) - start)
    gain[start:start + ramp] *= np.linspace(0, 1, ramp)
    return limit(sound * 10 ** (gain / 20)), amount


def encode(source, target, clear):
    """MP3を作り、語尾の音の量を返す。語尾をはっきりさせる言葉で破裂音がなければNone。"""
    sound, rate = sf.read(source)
    if rate != RATE:
        raise SystemExit(f"{source}: {rate}Hz は想定外です")
    sound, amount = master(sound), 0
    if clear:
        sound, amount = clear_end(sound)
        if sound is None:
            return None
    with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
        sf.write(wav.name, sound, RATE)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav.name, "-map_metadata", "-1",
                        "-b:a", "80k", str(target)], check=True)
    return amount


def words(text):
    return re.sub(r"[^a-z ]", "", text.lower()).strip()


def listen(model, path):
    """配信用のMP3そのものを聞き取らせ、(聞こえた言葉, 確信度) を返す。"""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-af", "adelay=200,apad=pad_dur=0.5",
                          "-ar", "16000", "-ac", "1", "-f", "f32le", "-"], check=True, capture_output=True).stdout
    parts = list(model.transcribe(np.frombuffer(raw, np.float32), language="en", beam_size=1,
                                  temperature=0, without_timestamps=True)[0])
    if not parts:
        return "", -9.0
    return "".join(p.text for p in parts).strip(), float(np.mean([p.avg_logprob for p in parts]))


def main():
    items = json.loads((ROOT / "config/english-voice/list.json").read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    model = WhisperModel("small.en", compute_type="int8")
    rows, failed = [], []
    for item in items:
        name, target = item["id"], OUT / f"{item['id']}.mp3"
        accepted = {words(item["text"]), *item.get("same", [])}
        if target.exists():
            heard, score = listen(model, target)
            rows.append((item, "置いてある音声", heard, words(heard) in accepted, target))
            if words(heard) not in accepted:
                failed.append(f"{name}: {heard}")
            continue
        best, misses = None, []
        for source in sorted((WORK / "takes").glob(f"*/{name}.wav")):
            candidate = source.with_suffix(".mp3")
            amount = encode(source, candidate, item.get("clearEnd"))
            if amount is None:
                misses.append("語尾の破裂音なし")
                continue
            heard, score = listen(model, candidate)
            if words(heard) not in accepted:
                misses.append(heard)
                continue
            # 語尾をはっきりさせる言葉は、もともと語尾がよく出ている録音を優先する。
            rank = amount if item.get("clearEnd") else score
            if best is None or rank > best[0]:
                best = (rank, candidate, heard, source.parent.name)
        if best is None:
            failed.append(f"{name}: {misses or '候補なし'}")
            print("×", failed[-1], flush=True)
            continue
        target.write_bytes(best[1].read_bytes())
        rows.append((item, f"候補{best[3]}", best[2], True, target))
        print("○", name, f"候補{best[3]} 評価{best[0]:.2f} 不合格{misses}", flush=True)
    write_page(rows)
    print(f"合格 {len(items) - len(failed)} / {len(items)}")
    if failed:
        raise SystemExit("\n".join(["不合格（generate.py --ids で作り直す）:", *failed]))


def write_page(rows):
    cells = "".join(
        f'<button data-a="{base64.b64encode(path.read_bytes()).decode()}">{html.escape(item["text"].rstrip("."))}'
        f'{"" if ok else "<small>要確認</small>"}{"<small>語尾はっきり</small>" if item.get("clearEnd") else ""}</button>' for item, _, _, ok, path in rows)
    WORK.mkdir(parents=True, exist_ok=True)
    (WORK / "index.html").write_text(PAGE.replace("{{cells}}", cells).replace("{{count}}", str(len(rows))))


PAGE = (Path(__file__).parent / "review-template.html").read_text()
if __name__ == "__main__":
    main()
