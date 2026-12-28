"""作る録音の一覧。1つの言葉を複数の声で録音する場合は、声ごとに1件へ分ける。"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONFIG = ROOT / "config/english-voice"
OUT = ROOT / "dist/assets/audio/english"
WORK = ROOT / "review/english-voice"

settings = json.loads((CONFIG / "voice.json").read_text())


def recordings():
    """声Aのファイル名は「言葉」、ほかの声は「言葉-声」（im-great-boy など）。"""
    return [{**item, "word": item["id"], "voice": voice,
             "id": item["id"] if voice == "a" else f"{item['id']}-{voice}"}
            for item in json.loads((CONFIG / "list.json").read_text())
            for voice in item.get("voices", ["a"])]
