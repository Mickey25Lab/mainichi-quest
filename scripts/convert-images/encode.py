"""正本PNGを、渡された条件どおりにWebPへ変換する。run.mjs から呼ばれる部品で、直接は使わない。

標準入力: {"settings": {...}, "jobs": [{...}]}（JSON）。標準出力: 1件ごとの結果（JSON）。
条件の値はここに書かない。正本は docs/asset-pipeline/画像生成パイプライン.md 第27章。
"""

from __future__ import annotations

import json
import sys
from concurrent.futures import ProcessPoolExecutor


def convert(task: tuple[dict, dict]) -> dict:
    from PIL import Image

    settings, job = task
    transparent = job["transparent"]
    try:
        with Image.open(job["png"]) as source:
            # WebPやJPEGの拡張子だけを .png に変えたものを、入力にしない。
            if source.format != "PNG":
                raise ValueError(f"中身がPNGではありません（{source.format}）。WebPやJPEGを元にした変換はできません")
            embedded = [key for key in ("icc_profile", "exif", "xmp", "XML:com.adobe.xmp") if source.info.get(key)]
            if embedded:
                raise ValueError(f"PNGに付加情報（{'・'.join(embedded)}）があります。第5章 Step D に従い、色味への影響を先に確認してください")
            image = source.convert("RGBA")
        alpha = image.getchannel("A")
        low, high = alpha.getextrema()
        if transparent and (low > 0 or high == 0):
            raise ValueError("背景が透明ではありません" if low > 0 else "何も描かれていません（全部が透明です）")
        if not transparent and low < 255:
            raise ValueError("背景は不透明のはずですが、透けている部分があります")
        thin_pixels = sum(alpha.histogram()[1:16])
        if not transparent:
            image = image.convert("RGB")
        size = (job["width"], job["height"])
        if image.size != size:
            image = image.resize(size, Image.Resampling[settings["resample"]])
        options = {"alpha_quality": job["alphaQuality"], "exact": job["exact"]} if transparent else {}
        image.save(job["webp"], format="WEBP", lossless=False, quality=job["quality"],
                   method=settings["method"], **options)

        with Image.open(job["webp"]) as output:
            output.load()
            if output.size != size or output.mode != ("RGBA" if transparent else "RGB"):
                raise ValueError(f"できたWebPが条件と違います（{output.size}、{output.mode}）")
            same_pixels = None
            if job.get("compare"):
                with Image.open(job["compare"]) as shipped:
                    same_pixels = visible(shipped) == visible(output)
        return {"ok": True, "thinPixels": thin_pixels if transparent else 0, "samePixels": same_pixels}
    except Exception as error:  # 1件の失敗を、名前と理由のわかる形で run.mjs へ返す。
        return {"ok": False, "error": str(error)}


def visible(image) -> tuple:
    """目に見える画素だけを取り出す（完全に透明な場所の色は、見えないので比べない）。"""
    from PIL import Image

    rgba = image.convert("RGBA")
    blank = Image.new("RGBA", rgba.size, (0, 0, 0, 0))
    blank.paste(rgba, mask=rgba.getchannel("A").point(lambda value: 255 if value else 0))
    return blank.size, blank.tobytes()


def main() -> int:
    if sys.argv[1:] == ["--versions"]:
        import PIL
        from PIL import features

        print(json.dumps({"pillow": PIL.__version__, "libwebp": features.version("webp")}))
        return 0
    request = json.load(sys.stdin)
    tasks = [(request["settings"], job) for job in request["jobs"]]
    if len(tasks) > 4:
        with ProcessPoolExecutor() as pool:
            results = list(pool.map(convert, tasks))
    else:
        results = [convert(task) for task in tasks]
    print(json.dumps(results))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
