# 日本語の意味の音声を作る（MQ-77）

「えいごのことば」で、英語の直後に読む日本語の意味を作る手順。声は英会話モード（MQ-22）の先生と同じ、文章から設計した架空の声。
準備・ライセンス・確認の限界は [`scripts/english-voice/README.md`](../english-voice/README.md) と同じ（日本語の聞き取りには `small` を使う）。

| 役割 | 場所 |
| --- | --- |
| 読む言葉の一覧（ファイル名は英単語） | `config/japanese-voice/list.json` |
| 聞き取りで正解とみなす表記（同じ読みの漢字など） | `config/japanese-voice/same.json` |
| 声の見本 | `asset-source/japanese-voice/voice-teacher.wav` |
| 配信する音声 | `dist/assets/audio/japanese/<英単語>.mp3` |

1. `list.json` に言葉を足す。アクセントが正しくなるように、画面がひらがなでも漢字で書く（「はた」は「旗」）。
2. 候補を作る：`/tmp/voice-gen/bin/python scripts/japanese-voice/generate.py`
3. 選ぶ：`/tmp/voice-check/bin/python scripts/japanese-voice/select.py`。不合格だけ `--ids … --first-take 4` で作り直す。
4. 声の高さの動きが標準語のアクセントと違う候補（「カエル」が「帰る」に聞こえるなど）は、ほかの候補のMP3に差し替える。自然さは機械で判定できないので、最後はKimiに聞いてもらう。

「カエル」は、「カエル！」と感嘆符を付けて作った声にした（Kimi決定、2026-12-29）。言い方がおかしい言葉だけ、この方法で作り直す。

「すうじあつめ」の案内（`dist/assets/audio/guide/number-cards.mp3`、MQ-163）も同じ声。読ませた文は「いちから順番に、押してね！」（`torch.manual_seed(3)`、`max_new_tokens=70`）。一覧には入れず、`generate.py` と同じ設定で1文だけ作った。

「えいごで おはなし」の「答えてみよう！」（`dist/assets/audio/talk/n-answer.mp3`、MQ-194）も同じ声。一覧には入れず、`generate.py` と同じ設定で同じ文を4つ同時に作り（`torch.manual_seed(1)`、`max_new_tokens=40`）、聞き取りと声の高さを確かめて選んだ。答える番の合図「ピコン」（`your-turn.mp3`）は `your-turn.py` で作る。
