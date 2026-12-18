"""Resize the underpass's two large PNG textures without mesh compression."""

import io
import json
import os
import struct
import tempfile
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "assets" / "models" / "underpass.glb"
BACKUP = ROOT / "backups" / "underpass-before-texture-resize.glb"
MAX_SIZE = 2048
MAX_FILE_BYTES = 25 * 1024 * 1024


def optimize() -> None:
    original = MODEL.read_bytes()
    magic, version, total = struct.unpack_from("<4sII", original)
    if (magic, version, total) != (b"glTF", 2, len(original)):
        raise ValueError("Invalid GLB header")
    json_size, json_type = struct.unpack_from("<I4s", original, 12)
    json_end = 20 + json_size
    bin_size, bin_type = struct.unpack_from("<I4s", original, json_end)
    bin_start = json_end + 8
    if json_type != b"JSON" or bin_type != b"BIN\0" or bin_start + bin_size != len(original):
        raise ValueError("Expected one JSON chunk and one BIN chunk")
    document = json.loads(original[20:json_end])
    binary = original[bin_start:]
    if len(document["buffers"]) != 1 or document["buffers"][0]["byteLength"] > len(binary):
        raise ValueError("Expected a single embedded buffer")

    views = document["bufferViews"]
    spans = sorted(
        (view.get("byteOffset", 0), view.get("byteOffset", 0) + view["byteLength"], index)
        for index, view in enumerate(views)
        if view.get("buffer") == 0
    )
    if len(spans) != len(views) or any(start < 0 or end > len(binary) for start, end, _ in spans):
        raise ValueError("Unsupported or out-of-range buffer view")
    if any(right[0] < left[1] for left, right in zip(spans, spans[1:])):
        raise ValueError("Overlapping buffer views cannot be safely repacked")

    BACKUP.parent.mkdir(parents=True, exist_ok=True)
    if BACKUP.exists():
        if BACKUP.read_bytes() != original:
            raise FileExistsError(f"Existing backup differs; refusing to overwrite: {BACKUP}")
    else:
        with BACKUP.open("xb") as backup:
            backup.write(original)
            backup.flush()
            os.fsync(backup.fileno())
        if BACKUP.read_bytes() != original:
            raise OSError("Backup verification failed")

    replacements = []
    for image in document.get("images", []):
        if image.get("mimeType") != "image/png" or "bufferView" not in image:
            continue
        index = image["bufferView"]
        view = views[index]
        start = view.get("byteOffset", 0)
        end = start + view["byteLength"]
        with Image.open(io.BytesIO(binary[start:end])) as source:
            if max(source.size) <= MAX_SIZE:
                continue
            if source.size != (4096, 4096):
                raise ValueError(f"Unexpected oversized texture dimensions: {source.size}")
            resized = source.copy()
            resized.thumbnail((MAX_SIZE, MAX_SIZE), Image.Resampling.LANCZOS)
            output = io.BytesIO()
            resized.save(output, format="PNG", optimize=True)
            encoded = output.getvalue()
            with Image.open(io.BytesIO(encoded)) as check:
                check.load()
                if check.size != resized.size or check.mode != source.mode:
                    raise ValueError("Resized texture validation failed")
            replacements.append((start, end, index, encoded))
            print(f"{image.get('name', index)}: {source.size} -> {resized.size}, {len(encoded)} bytes")
    if len(replacements) != 2 or len({item[2] for item in replacements}) != 2:
        raise ValueError("Expected exactly two distinct oversized PNG textures")

    rebuilt = bytearray()
    cursor = 0
    shifts = []
    for start, end, index, encoded in sorted(replacements):
        rebuilt.extend(binary[cursor:start])
        rebuilt.extend(encoded)
        rebuilt.extend(b"\0" * (-len(encoded) % 4))
        shifts.append((end, len(encoded) + (-len(encoded) % 4) - (end - start)))
        views[index]["byteLength"] = len(encoded)
        cursor = end
    rebuilt.extend(binary[cursor:])
    for start, _, index in spans:
        views[index]["byteOffset"] = start + sum(delta for end, delta in shifts if end <= start)
    document["buffers"][0]["byteLength"] = len(rebuilt)

    json_data = json.dumps(document, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    json_data += b" " * (-len(json_data) % 4)
    if len(rebuilt) % 4:
        raise ValueError("Repacked binary chunk is not aligned")
    total_size = 12 + 8 + len(json_data) + 8 + len(rebuilt)
    if total_size >= MAX_FILE_BYTES:
        raise ValueError(f"Optimized model still exceeds the 25 MiB limit: {total_size} bytes")
    result = (
        struct.pack("<4sII", b"glTF", 2, total_size)
        + struct.pack("<I4s", len(json_data), b"JSON")
        + json_data
        + struct.pack("<I4s", len(rebuilt), b"BIN\0")
        + rebuilt
    )
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(dir=MODEL.parent, suffix=".tmp", delete=False) as temporary:
            temp_path = Path(temporary.name)
            temporary.write(result)
            temporary.flush()
            os.fsync(temporary.fileno())
        os.replace(temp_path, MODEL)
    finally:
        if temp_path is not None and temp_path.exists():
            temp_path.unlink()
    print(f"Backup: {BACKUP}")
    print(f"Model: {len(original)} -> {len(result)} bytes")


if __name__ == "__main__":
    optimize()
