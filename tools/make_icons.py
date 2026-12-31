#!/usr/bin/env python3
"""Generate placeholder PNG icons if they are missing.

Pure standard library, so it also runs in GitHub Actions without extra
dependencies. Existing icon.png files are never overwritten: drop in your
own artwork and it will be used as-is.
"""

import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SIZE = 512

# 5x7 block letters, scaled up when drawn.
LETTERS = {
    "Y": [
        "10001",
        "10001",
        "01010",
        "00100",
        "00100",
        "00100",
        "00100",
    ],
    "H": [
        "10001",
        "10001",
        "10001",
        "11111",
        "10001",
        "10001",
        "10001",
    ],
}


def chunk(kind: bytes, data: bytes) -> bytes:
    return (
        struct.pack(">I", len(data))
        + kind
        + data
        + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    )


def write_png(path: Path, letter: str, top, bottom):
    rows = []
    glyph = LETTERS.get(letter.upper(), LETTERS["Y"])
    cell = 34
    glyph_w = cell * 5
    glyph_h = cell * 7
    x0 = (SIZE - glyph_w) // 2
    y0 = (SIZE - glyph_h) // 2

    for y in range(SIZE):
        t = y / (SIZE - 1)
        base = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        row = bytearray()
        row.append(0)  # filter: none
        for x in range(SIZE):
            r, g, b = base
            # white inner border
            if 36 <= x < SIZE - 36 and 36 <= y < SIZE - 36:
                if x < 46 or x >= SIZE - 46 or y < 46 or y >= SIZE - 46:
                    r, g, b = 255, 255, 255
            # block letter
            gx = (x - x0) // cell
            gy = (y - y0) // cell
            if 0 <= gx < 5 and 0 <= gy < 7 and glyph[gy][gx] == "1":
                r, g, b = 255, 255, 255
            row += bytes((r, g, b))
        rows.append(bytes(row))

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", SIZE, SIZE, 8, 2, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(b"".join(rows), 9))
    png += chunk(b"IEND", b"")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png)


def ensure(path: Path, letter: str, top, bottom):
    if path.is_file():
        print(f"保留已有图标：{path.relative_to(ROOT)}")
        return
    write_png(path, letter, top, bottom)
    print(f"已生成占位图标：{path.relative_to(ROOT)}")


def main():
    ensure(ROOT / "icon.png", "Y", (64, 110, 255), (124, 58, 237))
    tweaks = ROOT / "tweaks"
    if tweaks.is_dir():
        for tweak_dir in sorted(p for p in tweaks.iterdir() if p.is_dir()):
            letter = tweak_dir.name[:1] or "Y"
            ensure(tweak_dir / "icon.png", letter, (16, 185, 129), (14, 116, 233))


if __name__ == "__main__":
    main()
