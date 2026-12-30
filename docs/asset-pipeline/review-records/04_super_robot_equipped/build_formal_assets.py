"""正式PNG20枚から、装備付きスーパーロボットの正式WebP・dist・記録・画像メトリクスを作り直す。"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

import PIL
from PIL import Image, features


ROOT = Path(__file__).resolve().parents[4]
CATEGORY = "04_super_robot_equipped"
PNG_DIR = ROOT / "asset-source" / "collection" / CATEGORY / "png"
WEBP_DIR = ROOT / "asset-source" / "collection" / CATEGORY / "webp"
DIST_DIR = ROOT / "dist" / "assets" / "collection" / CATEGORY
METRICS = ROOT / "dist" / "scripts" / "artwork-metrics.js"
MANIFEST = Path(__file__).with_name("formal_webp_manifest.json")
PNG_MANIFEST = Path(__file__).with_name("formal_png_manifest.json")

SOURCE_SIZE = (1254, 1254)
OUTPUT_SIZE = (896, 896)
RGB_QUALITY = 70
ALPHA_QUALITY = 60


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def relative(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def main() -> None:
    masters = {row["id"]: row for row in json.loads(PNG_MANIFEST.read_text(encoding="utf-8"))["files"]}
    sources = sorted(PNG_DIR.glob("*.png"))
    if len(sources) != 20:
        raise RuntimeError(f"expected 20 master PNGs, found {len(sources)}")
    for directory in (WEBP_DIR, DIST_DIR):
        if {path.stem for path in directory.glob("*.webp")} != {path.stem for path in sources}:
            raise RuntimeError(f"unexpected WebP set in {directory}")

    metrics = METRICS.read_text(encoding="utf-8")
    records = []
    for png in sources:
        number, slug = re.fullmatch(r"(\d\d)_(.+)_super_robot_equipped", png.stem).groups()
        if sha256(png) != masters[number]["sha256"]:
            raise RuntimeError(f"master PNG does not match formal_png_manifest.json: {png.name}")
        with Image.open(png) as source:
            if source.size != SOURCE_SIZE or source.mode != "RGBA":
                raise RuntimeError(f"invalid master PNG: {png.name} {source.size} {source.mode}")
            resized = source.resize(OUTPUT_SIZE, Image.Resampling.LANCZOS)
        webp = WEBP_DIR / f"{png.stem}.webp"
        resized.save(webp, format="WEBP", lossless=False, quality=RGB_QUALITY,
                     alpha_quality=ALPHA_QUALITY, method=6, exact=False)
        dist = DIST_DIR / webp.name
        shutil.copyfile(webp, dist)
        with Image.open(dist) as output:
            output.load()
            metadata = [key for key in ("exif", "icc_profile", "xmp") if output.info.get(key)]
            if output.size != OUTPUT_SIZE or output.mode != "RGBA" or metadata:
                raise RuntimeError(f"invalid WebP: {dist.name} {output.size} {output.mode} {metadata}")
            bbox = list(output.getchannel("A").getbbox())
        key = f'"assets/collection/{CATEGORY}/{webp.name}":'
        metrics, count = re.subn(re.escape(key) + r"\[[^]]*\]",
                                 key + json.dumps([*OUTPUT_SIZE, *bbox], separators=(",", ":")), metrics)
        if count != 1:
            raise RuntimeError(f"artwork metrics entry not found: {webp.name}")
        records.append({
            "id": number,
            "slug": slug,
            "name_ja": masters[number]["name"],
            "input_png": relative(png),
            "input_png_sha256": sha256(png),
            "input_png_bytes": png.stat().st_size,
            "output_webp": relative(webp),
            "dist_webp": relative(dist),
            "output_webp_sha256": sha256(webp),
            "output_webp_bytes": webp.stat().st_size,
            "decoded_size": list(OUTPUT_SIZE),
            "decoded_mode": "RGBA",
            "alpha_bbox": bbox,
            "metadata_keys": metadata,
            "asset_source_dist_byte_identical": sha256(webp) == sha256(dist),
        })

    METRICS.write_text(metrics, encoding="utf-8")
    total = sum(record["output_webp_bytes"] for record in records)
    manifest = {
        "category": CATEGORY,
        "status": "formal",
        "generated_on": datetime.now(timezone(timedelta(hours=9))).date().isoformat(),
        "source_policy": "Each WebP is generated directly from the corresponding formal PNG.",
        "tool": {"name": "Pillow", "version": PIL.__version__, "libwebp_version": features.version("webp")},
        "settings": {
            "format": "WebP",
            "lossless": False,
            "quality": RGB_QUALITY,
            "alpha_quality": ALPHA_QUALITY,
            "method": 6,
            "resize": "LANCZOS",
            "size": list(OUTPUT_SIZE),
            "transparency": "preserved",
            "metadata": "EXIF/ICC/XMP not written",
        },
        "files": records,
        "summary": {
            "count": len(records),
            "total_webp_bytes": total,
            "asset_source_dist_sha256_matches": sum(r["asset_source_dist_byte_identical"] for r in records),
        },
    }
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(records)} WebPs, {total} bytes")


if __name__ == "__main__":
    main()
