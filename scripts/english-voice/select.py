"""候補を配信用のMP3に整え、別のAIに聞き取らせて、合格したものから選ぶ。

声の高さと語尾の上がり調子も測り、ほかの言葉とそろわないものを落とす。

使い方: python scripts/english-voice/select.py
合格した言葉だけを dist/assets/audio/english/ に置き、確認ページを
review/english-voice/index.html に作る。1つでも不合格があれば終了コード1。
すでに置かれている音声は変えない。作り直すときは、先にそのMP3を消す。
"""
import base64
import html
import re
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import parselmouth
import soundfile as sf
from faster_whisper import WhisperModel

from recordings import OUT, WORK, recordings, settings

RATE = 24000
FRAME = 120  # 5ミリ秒
CLEAR_END_DB = -23  # 語尾の破裂音の強さ。「2 はっきり」（Kimi決定、2026-12-28）
# 声の高さ。220Hzを0とした半音の数で、声ごとの標準（voice.json の pitch）からの差で見る。
# 声Aの標準は4。Kimiが低すぎる（man: -3.4）、高すぎる（cup: 15.7）、
# 語尾が上がって変（pen: +6.9）と感じた語を不合格にし、ほかの語を通す範囲（2026-12-28）。
PITCH_LOW, PITCH_HIGH, PITCH_RISE = -7, 9, 5
# 文では、最後の0.06秒が、その直前の0.25秒からどれだけ動いたかで語尾を見る。
# 「はい・いいえ」で答える質問（一覧の rise）は2以上の上がり、ほかの文は2未満を合格にする。
SENTENCE_RISE = 2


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
             if level[i + 1:end + 1].max() - level[i] >= 10 and level[max(0, i - 60):i].max() - level[i] >= 15
             and level[i + 1:end + 1].max() < CLEAR_END_DB + 5]  # 母音が残る位置は、語と語の切れ目なので除く
    if not quiet:
        return None
    start = min(quiet, key=lambda i: level[i])
    burst = level[start:end + 1]
    return start * FRAME, burst.max(), 10 * np.log10((10 ** (burst / 10)).sum())


def clear_end(sound):
    """日本の子どもが聞き落としやすい語尾の破裂音だけを大きくする。(音, 元の音の量) を返す。"""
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


def pitch_track(sound):
    """声が出ている所の (高さ（半音）, 音量) を0.005秒ごとに返す。"""
    track = parselmouth.Sound(sound.astype(float), RATE).to_pitch_ac(
        time_step=.005, pitch_floor=110, pitch_ceiling=700, octave_cost=.02, octave_jump_cost=.6)
    hertz = track.selected_array["frequency"]
    level = np.sqrt(np.convolve(sound ** 2, np.ones(480) / 480, "same"))
    level = level[np.clip((track.xs() * RATE).astype(int), 0, len(sound) - 1)]
    voiced = (hertz > 0) & (level > level.max() * .15)
    return 12 * np.log2(hertz[voiced] / 220), level[voiced]


def middle(tone, level):
    """音量で重みを付けた、高さの中央。"""
    order = np.argsort(tone)
    total = np.cumsum(level[order])
    return float(tone[order][np.searchsorted(total, total[-1] / 2)])


def pitch(sound):
    """単語の声の高さの (中央, 語尾の上がり幅) を半音で返す。測れなければNone。"""
    tone, level = pitch_track(sound)
    # 1オクターブ近い急な飛びは、息や破裂音での測り間違いなので、最初の飛びから後ろを使わない。
    jump = np.where(np.abs(np.diff(tone)) > 7)[0]
    late = [j + 1 for j in jump if j + 1 >= len(tone) / 2]
    if late:
        tone, level = tone[:late[0]], level[:late[0]]
    if len(tone) < 8:
        return None
    return middle(tone, level), float(np.median(tone[-max(3, len(tone) // 5):]) - np.median(tone[:len(tone) // 2]))


def sentence_pitch(sound):
    """文の声の高さの (中央, 語尾の動き) を半音で返す。測れなければNone。"""
    tone, level = pitch_track(sound)
    if len(tone) < 40:
        return None
    return middle(tone, level), float(np.median(tone[-12:]) - np.median(tone[-62:-12]))


def pitch_problem(path, item):
    """配信用のMP3の声の高さを調べ、(中央の高さ, 問題の説明) を返す。問題がなければ説明は空。"""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ar", str(RATE), "-ac", "1",
                          "-f", "f32le", "-"], check=True, capture_output=True).stdout
    sentence = " " in item["text"]
    found = (sentence_pitch if sentence else pitch)(np.frombuffer(raw, np.float32))
    if found is None:
        return 0, "高さを測れない"
    center, rise = found
    offset = center - settings["voices"][item["voice"]]["pitch"]
    rising = rise >= SENTENCE_RISE if sentence else rise > PITCH_RISE
    notes = [note for bad, note in ((offset < PITCH_LOW, "低すぎる"), (offset > PITCH_HIGH, "高すぎる"),
                                    (rising and not item.get("rise"), "語尾が上がる"),
                                    (item.get("rise") and not rising, "質問なのに語尾が上がらない")) if bad]
    return center, f"{'・'.join(notes)}（高さ{center:+.1f}、語尾{rise:+.1f}）" if notes else ""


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
    items = recordings()
    OUT.mkdir(parents=True, exist_ok=True)
    model = WhisperModel("small.en", compute_type="int8")
    rows, failed = [], []
    for item in items:
        name, target = item["id"], OUT / f"{item['id']}.mp3"
        accepted = {words(item["text"]), *item.get("same", [])}
        if target.exists():
            heard, score = listen(model, target)
            problem = pitch_problem(target, item)[1] or ("" if words(heard) in accepted else f"「{heard}」に聞こえる")
            rows.append((item, "置いてある音声", heard, not problem, target))
            if problem:
                failed.append(f"{name}: {problem}")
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
            center, problem = pitch_problem(candidate, item)
            if problem:
                misses.append(problem)
                continue
            # 声の高さが標準に近い録音を優先する。語尾をはっきりさせる言葉では、
            # もともと語尾がよく出ていることも合わせて比べる。
            rank = (amount if item.get("clearEnd") else score * 10) - abs(center - settings["voices"][item["voice"]]["pitch"])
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
    # 今回作った音声を先頭に並べ、聞く人がそこだけ確かめられるようにする。
    rows = sorted(rows, key=lambda row: row[1] == "置いてある音声")
    cells = "".join(
        f'<button data-a="{base64.b64encode(path.read_bytes()).decode()}">{html.escape(item["text"].rstrip("."))}{MARK[item["voice"]]}'
        f'{"" if ok else "<small>要確認</small>"}{"" if made == "置いてある音声" else "<small>今回作成</small>"}</button>'
        for item, made, _, ok, path in rows)
    WORK.mkdir(parents=True, exist_ok=True)
    (WORK / "index.html").write_text(PAGE.replace("{{cells}}", cells).replace("{{count}}", str(len(rows))))


MARK = {"a": "", "boy": "<small>男の子</small>", "girl": "<small>女の子</small>"}
PAGE = (Path(__file__).parent / "review-template.html").read_text()
if __name__ == "__main__":
    main()
