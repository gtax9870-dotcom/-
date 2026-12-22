#!/usr/bin/env python3
"""SVG -> PNG 아이콘 생성기.

각 확장의 icons/icon.svg 를 읽어 크롬 웹 스토어가 요구하는
16/32/48/128px PNG 를 같은 폴더에 만든다.

의존: svglib, reportlab, pypdfium2, Pillow
사용: python3 tools/build_icons.py [확장폴더 ...]
"""
import io
import os
import sys

from svglib.svglib import svg2rlg
from reportlab.graphics import renderPDF
import pypdfium2 as pdfium
from PIL import Image

SIZES = (16, 32, 48, 128)
SUPERSAMPLE = 8  # 8배로 그린 뒤 LANCZOS 로 줄여 계단 현상을 없앤다


def svg_to_png(svg_path: str, out_png: str, size: int) -> None:
    drawing = svg2rlg(svg_path)
    if drawing is None:
        raise RuntimeError(f"SVG 를 읽지 못했습니다: {svg_path}")
    buf = io.BytesIO()
    renderPDF.drawToFile(drawing, buf)
    buf.seek(0)
    doc = pdfium.PdfDocument(buf)
    page = doc[0]
    scale = (size * SUPERSAMPLE) / float(drawing.width)
    bmp = page.render(scale=scale)
    img = bmp.to_pil().convert("RGBA")
    img = img.resize((size, size), Image.LANCZOS)
    img.save(out_png, "PNG", optimize=True)
    doc.close()


def build(ext_dir: str) -> list:
    icon_dir = os.path.join(ext_dir, "icons")
    svg = os.path.join(icon_dir, "icon.svg")
    if not os.path.exists(svg):
        raise SystemExit(f"icon.svg 가 없습니다: {svg}")
    made = []
    for s in SIZES:
        out = os.path.join(icon_dir, f"icon{s}.png")
        svg_to_png(svg, out, s)
        made.append(out)
    return made


def main() -> int:
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    targets = sys.argv[1:] or [
        "ai-chat-exporter",
        "hometax-expense-extractor",
        "creator-seo-checker",
    ]
    for name in targets:
        ext_dir = name if os.path.isdir(name) else os.path.join(root, name)
        made = build(ext_dir)
        for p in made:
            print(f"{os.path.getsize(p):>6} B  {p}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
