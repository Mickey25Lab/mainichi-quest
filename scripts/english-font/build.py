#!/usr/bin/env python3
"""英語の学習画面の書体（dist/assets/ui/english/mique-english.woff2）を作る。

元は SIL の Andika 6.200 の太字（Andika-Bold.ttf、SIL Open Font License 1.1）。
Google Fonts の Andika には、まっすぐな t・y が入っていないため使えない。
  1. 小文字 t・y と大文字 Q を、同じ書体の中にある別の形（まっすぐな t・y、線が内側まで通る Q）に替える。
  2. 英語の表示に使う字だけを抜き出す。
  3. 書体の名前を変える（「Andika」と「SIL」は、手を加えた書体には使えない決まり）。

使い方: pip install fonttools brotli
        python3 scripts/english-font/build.py Andika-Bold.ttf dist/assets/ui/english/mique-english.woff2
"""
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

NAME = "Mique English"
SHAPES = {"t": "t.NoTailT", "y": "y.NoTailY", "Q": "Q.DiagTail"}
CHARACTERS = "".join(map(chr, range(0x20, 0x7F))) + "‘’“”…–—"


def main(source, target):
    font = TTFont(source)
    for table in font["cmap"].tables:
        if table.isUnicode():
            for letter, glyph in SHAPES.items():
                if ord(letter) in table.cmap:
                    table.cmap[ord(letter)] = glyph

    options = subset.Options()
    options.layout_features = ["kern"]
    options.hinting = False
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    options.drop_tables += ["Silf", "Silt", "Glat", "Gloc", "Feat", "Sill"]
    subsetter = subset.Subsetter(options)
    subsetter.populate(text=CHARACTERS)
    subsetter.subset(font)

    names = {1: NAME, 2: "Bold", 3: f"{NAME} Bold 1.0", 4: f"{NAME} Bold", 5: "Version 1.0", 6: "MiqueEnglish-Bold"}
    for record in font["name"].names:
        if record.nameID in names:
            record.string = names[record.nameID]
    font.flavor = "woff2"
    font.save(target)


if __name__ == "__main__":
    main(*sys.argv[1:])
