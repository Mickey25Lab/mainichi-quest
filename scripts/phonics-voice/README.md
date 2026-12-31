# フォニックスの音声（MQ-157）

「フォニックスでよんでみよう」で使う音。声は「えいごで おはなし」の男の子（`config/english-voice/voice.json` の `boy`）で、実在の人の声ではない。
準備・ライセンス・確認の限界は [`scripts/english-voice/README.md`](../english-voice/README.md) と同じ。

| 音 | 場所 |
| --- | --- |
| 使っている文字の音・単語・案内 | `dist/assets/audio/phonics/` |
| まだ使っていない文字の音（A〜Zの残り13個。2026-12-31にKimiが26音とも承認） | `asset-source/phonics-voice/` |

言葉を足すときは、足りない文字の音を `asset-source/phonics-voice/` から `dist/assets/audio/phonics/` へ移し、単語の声と `dist/scripts/phonics-lesson.js` の `vocabulary` を足す。今の画面は3文字の言葉だけに対応する。

## 作り方
- **文字の音**：文字の名前を読ませると「ピー」などになるため、その音を含む単語を読ませて、音の部分だけを切り出す（例：p は Pop、a は After、u は Mud、f は Wolf）。声を出す音は、長さと高さ（中央の値で270〜308Hz）を praat（parselmouth）でそろえる。
- **単語**：`Cat.` `Dog.` `Sun.` `Box.` `Pig.` を読ませ、聞き取り（Whisper）で合格した候補を選ぶ。短い単語は高くなったり語尾が上がったりするので、語尾が下がる高さにそろえる。
- **大きさ**：文字の音と単語は -22.6dB（声が出ている所の平均）を目安にする。アプリでは `english-voice.js` が2.8倍にする。
- **日本語の案内**：[`scripts/japanese-voice/generate.py`](../japanese-voice/generate.py) と同じ設定で作る。読ませた文は、letters「文字の音を聞いて、まねしてね！」、link「ゆっくり、つなげるよ！」、ball「ボールに合わせて、言ってみよう！」、read「つなげると、なんて読むかな？」、touch「文字を触ると、音が出るよ！」、answer「答えを聞いて、まねしてね！」、praise「読めたね！」、cheer「英語を、どんどん読めるね！」。

機械では自然さを判定できないので、作り直したら必ずKimiに聞いてもらう。
