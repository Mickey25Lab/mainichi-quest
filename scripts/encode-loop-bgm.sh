#!/usr/bin/env bash
# ループBGMの原本（WAV）から、配信用のMP3を作る。
#
# MP3は先頭に短い無音が付き、その長さはブラウザによって違う。そのまま繰り返すと、
# つなぎ目が途切れることがある。そこで曲の前後に、つながる側の音を PAD 秒ずつ足す。
# PAD 秒の位置から「原本と同じ長さ」だけを繰り返せば、無音の長さに関係なくつながる。
# 表示された loop の値を、dist/app.js の bgmConfig.tracks に設定する。
#
# 使い方: scripts/encode-loop-bgm.sh 原本.wav 出力.mp3 [ビットレート]
set -euo pipefail
src=$1; out=$2; bitrate=${3:-160k}; pad=0.5
rate=$(ffprobe -v error -select_streams a:0 -show_entries stream=sample_rate -of csv=p=0 "$src")
samples=$(ffprobe -v error -select_streams a:0 -show_entries stream=duration_ts -of csv=p=0 "$src")
pad_samples=$(awk -v r="$rate" -v p="$pad" 'BEGIN { printf "%d", r * p }')
ffmpeg -v error -y -i "$src" -filter_complex "
  [0:a]asplit=3[a][b][c];
  [a]atrim=start_sample=$((samples - pad_samples)),asetpts=PTS-STARTPTS[head];
  [c]atrim=end_sample=${pad_samples},asetpts=PTS-STARTPTS[tail];
  [head][b][tail]concat=n=3:v=0:a=1[out]" \
  -map "[out]" -map_metadata 0 -c:a libmp3lame -b:a "$bitrate" "$out"
awk -v n="$samples" -v r="$rate" -v p="$pad" \
  'BEGIN { printf "loop: { startSeconds: %s, durationSeconds: %.6f }\n", p, n / r }'
