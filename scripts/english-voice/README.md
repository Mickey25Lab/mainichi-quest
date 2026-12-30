# 英語の音声を作る（MQ-75）

英単語や日常会話のフレーズを、決めた声で音声にして `dist/assets/audio/english/` に入れる手順。
単語と問いかけの声は「A 明るくやさしい先生」（Kimi決定、2026-12-27）、フレーズの回答は「男の子1」（Kimi決定、2026-12-28）。「女の子2」も気に入られたが、聞いて確かめる量を半分にするため録音しない。見本は残してあり、後から同じ声で足せる。無料の音声AIを手元の環境で動かすため、アカウント・APIキー・課金は不要。

| 役割 | 場所 |
| --- | --- |
| 作る言葉の一覧 | `config/english-voice/list.json` |
| 声の設定 | `config/english-voice/voice.json` |
| 声の見本（同じ声を再現するために必須） | `asset-source/english-voice/voice-a.wav`・`voice-boy.wav`・`voice-girl.wav` |
| 配信する音声 | 声A：`dist/assets/audio/english/<id>.mp3`、男の子の声：`<id>-boy.mp3` |
| アプリでの再生 | `dist/scripts/english-voice.js` |
| 候補と確認ページ（コミットしない） | `review/english-voice/` |

## 準備

通信先として `huggingface.co` と `us.aws.cdn.hf.co` の許可が必要。`ffmpeg` も使う。

```bash
python3.12 -m venv /tmp/voice-gen && /tmp/voice-gen/bin/pip install qwen-tts==0.1.1 soundfile
python3 -m venv /tmp/voice-check && /tmp/voice-check/bin/pip install faster-whisper==1.2.1 praat-parselmouth==0.4.7 soundfile
export HF_HUB_DISABLE_XET=1
```

## 言葉を足す

1. `list.json` に1行足す。`id` はファイル名（小文字）、`text` は読み上げる文。単語は `"Cat."` のように大文字で始めてピリオドを付ける。
   同じ音の別の語に聞き取られる場合は、`"same": ["son"]` のように許す語を書く。発音が違う語は書かない。
   フレーズの `id` は、英文を小文字にし、記号を除いて `-` でつなぐ（`"I'm good."` は `im-good`）。
   子どもが答えるフレーズには `"voices": ["boy"]` を付ける。問いかけにも使う文は `["a", "boy"]` にする。付けなければ声Aだけになる。
   「はい・いいえ」で答える質問（`Are you hungry?` など）には `"rise": true` を付ける。`How are you?` のような質問には付けない。
   p・t・k・b・d・g の音で終わる単語とフレーズには `"clearEnd": true` を付ける。日本の子どもが聞き落としやすい語尾だけを、「2 はっきり」の強さ（Kimi決定、2026-12-28）に大きくする。ほかの語尾はそのままにする。
   「Nice to meet you」は「ミーチュー」とつなげて読む（Kimi決定、2026-12-29）。作るときだけ `text` を `Nice to mee chew.`、男の子は `Nice to meet chew, too.` と書き換える。
2. 候補を作る。まだ音声がない言葉だけが対象になる。見本と違う人の声に聞こえる候補は自動で捨てる。48語×3候補で、CPU 4コアで約8分。
   `/tmp/voice-gen/bin/python scripts/english-voice/generate.py`
3. 整えて、聞き取りと声の高さのチェックに合格したものを配置する。
   `/tmp/voice-check/bin/python scripts/english-voice/select.py`
4. 不合格の言葉だけを、番号をずらして作り直し、3を繰り返す。
   `/tmp/voice-gen/bin/python scripts/english-voice/generate.py --ids pig,im-great-boy --first-take 4`
5. `review/english-voice/index.html` をKimiに聞いてもらう。気になる音は、そのMP3を消して4から作り直す。
6. `node --test tests/english-voice.test.cjs` を通し、PRにする。

## 音量

配置するMP3は、`select.py` が全部を同じ音量（-17dB）にそろえる。アプリでは `english-voice.js` が読み込み時に約9dB上げる（MQ-156）。声全体の大きさを変えるときは、MP3を作り直さず `english-voice.js` の `boost` を変える。

## 同じ人の声かのチェック

同じ見本から作っても、たまに別の人のような声になる。男の子の「I'm great!」が声Aに近い低い声になり、Kimiが気づいた（2026-12-28）。
`generate.py` は、3つの見本のどれに近いかを候補ごとに測り、目的の声がほかの声よりはっきり近くなければ捨てる（`voice_check.py`）。

## 声の高さのチェック

`select.py` は、声の高さ（220Hzを0とした半音の数）を測り、次の音声を落とす。すでに配置した音声も毎回調べる。
範囲は、Kimiが実際に聞いて変だと感じた3語（man は低すぎる、cup は高すぎる、pen は語尾が上がる）を基準に決めた（2026-12-28）。

- 全体が、声ごとの標準（`voice.json` の `pitch`）から7半音より低い、または9半音より高い。声Aは標準が+4なので、-3未満と+13超
- 語尾が5半音より大きく上がり、質問のように聞こえる

合格した候補の中では、標準の高さに近いものを優先する。

フレーズ（空白を含むもの）は、最後の0.06秒が、その直前の0.25秒からどれだけ動いたかで語尾を見る。
`"rise": true` の質問は2半音以上の上がり、ほかのフレーズは2半音未満を合格にする。

## 確認の限界

- 聞き取りチェックは、別の言葉に聞こえる音を落とすためのもの。声の高さのチェックも、強弱の付け方や発音の自然さまでは判定できないので、最後は人が聞く。
- つづりが同じで読みが違う語（wind など）は区別できない。人が必ず確かめる。

## ライセンス

- 音声：Qwen3-TTS（Apache-2.0）。声の見本は文章の説明から設計した架空の声で、実在の人の声は使っていない。
- 確認：faster-whisper と small.en（どちらもMIT）、声の高さの測定に praat-parselmouth（GPL-3.0）。どれも手元の確認に使うだけで、配信物には含めない。
