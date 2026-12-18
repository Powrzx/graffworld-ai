import json
import struct
import unittest
from pathlib import Path


MODEL = Path(__file__).resolve().parent.parent / "assets" / "models" / "underpass.glb"


class UnderpassModelTests(unittest.TestCase):
    def test_texture_sizes_and_embedded_buffer_bounds(self):
        data = MODEL.read_bytes()
        magic, version, length = struct.unpack_from("<4sII", data)
        self.assertEqual((magic, version, length), (b"glTF", 2, len(data)))
        self.assertLess(len(data), 20 * 1024 * 1024)
        json_size, json_type = struct.unpack_from("<I4s", data, 12)
        self.assertEqual(json_type, b"JSON")
        json_end = 20 + json_size
        document = json.loads(data[20:json_end])
        names = {node.get("name") for node in document["nodes"]}
        self.assertIn("UFO_Grassland", names)
        self.assertTrue({f"Flats2 | block {number}" for number in (1, 2, 3)} <= names)
        self.assertFalse(document.get("extensionsRequired"))
        bin_size, bin_type = struct.unpack_from("<I4s", data, json_end)
        binary = data[json_end + 8:]
        self.assertEqual(bin_type, b"BIN\0")
        self.assertEqual(bin_size, len(binary))
        self.assertEqual(document["buffers"][0]["byteLength"], bin_size)
        for view in document["bufferViews"]:
            self.assertEqual(view["buffer"], 0)
            self.assertEqual(view.get("byteOffset", 0) % 4, 0)
            self.assertLessEqual(view.get("byteOffset", 0) + view["byteLength"], bin_size)
        for name in ("Image_0", "Image_0.001"):
            image = next(image for image in document["images"] if image.get("name") == name)
            view = document["bufferViews"][image["bufferView"]]
            start = view.get("byteOffset", 0)
            png = binary[start:start + view["byteLength"]]
            self.assertEqual(image["mimeType"], "image/png")
            self.assertEqual(png[:8], b"\x89PNG\r\n\x1a\n")
            self.assertEqual(struct.unpack_from(">II", png, 16), (2048, 2048))
        for image in document["images"]:
            if image.get("mimeType") != "image/png":
                continue
            view = document["bufferViews"][image["bufferView"]]
            start = view.get("byteOffset", 0)
            self.assertLessEqual(max(struct.unpack_from(">II", binary, start + 16)), 2048)


if __name__ == "__main__":
    unittest.main()
