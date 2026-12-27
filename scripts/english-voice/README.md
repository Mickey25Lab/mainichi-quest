# 英語の音声を作る（MQ-75）

英単語や日常会話のフレーズを、決めた声で音声にして `dist/assets/audio/english/` に入れる手順。
声は「A 明るくやさしい先生」（Kimi決定、2026-12-27）。無料の音声AIを手元の環境で動かすため、アカウント・APIキー・課金は不要。

| 役割 | 場所 |
| --- | --- |
| 作る言葉の一覧 | `config/english-voice/list.json` |
| 声の設定 | `config/english-voice/voice.json` |
| 声の見本（同じ声を再現するために必須） | `asset-source/english-voice/voice-a.wav` |
| 配信する音声 | `dist/assets/audio/english/<id>.mp3` |
| アプリでの再生 | `dist/scripts/english-voice.js` |
| 候補と確認ページ（コミットしない） | `review/english-voice/` |

## 準備

通信先として `huggingface.co` と `us.aws.cdn.hf.co` の許可が必要。`ffmpeg` も使う。

```bash
python3.12 -m venv /tmp/voice-gen && /tmp/voice-gen/bin/pip install qwen-tts==0.1.1 soundfile
python3 -m venv /tmp/voice-check && /tmp/voice-check/bin/pip install faster-whisper==1.2.1 soundfile
export HF_HUB_DISABLE_XET=1
```

## 言葉を足す

1. `list.json` に1行足す。`id` はファイル名（小文字）、`text` は読み上げる文。単語は `"Cat."` のように大文字で始めてピリオドを付ける。
   同じ音の別の語に聞き取られる場合は、`"same": ["son"]` のように許す語を書く。発音が違う語は書かない。
   p・t・k で終わる単語には `"clearEnd": true` を付ける。日本の子どもが聞き落としやすい語尾だけを、「2 はっきり」の強さ（Kimi決定、2026-12-28）に大きくする。b・d・g など、ほかの語尾はそのままにする。
2. 候補を作る。まだ音声がない言葉だけが対象になる。48語×3候補で、CPU 4コアで約8分。
   `/tmp/voice-gen/bin/python scripts/english-voice/generate.py`
3. 整えて、聞き取りチェックに合格したものを配置する。
   `/tmp/voice-check/bin/python scripts/english-voice/select.py`
4. 不合格の言葉だけを、番号をずらして作り直し、3を繰り返す。
   `/tmp/voice-gen/bin/python scripts/english-voice/generate.py --ids pig,dog --first-take 4`
5. `review/english-voice/index.html` をKimiに聞いてもらう。気になる音は、そのMP3を消して4から作り直す。
6. `node --test tests/english-voice.test.cjs` を通し、PRにする。

## 確認の限界

- 聞き取りチェックは、別の言葉に聞こえる音を落とすためのもの。発音の自然さや明るさは判定できないので、最後は人が聞く。
- つづりが同じで読みが違う語（wind など）は区別できない。人が必ず確かめる。

## ライセンス

- 音声：Qwen3-TTS（Apache-2.0）。声の見本は文章の説明から設計した架空の声で、実在の人の声は使っていない。
- 確認：faster-whisper と small.en（どちらもMIT）。配信物には含めない。
