import json
import struct
import unittest
from pathlib import Path


MODEL = Path(__file__).resolve().parent.parent / "assets" / "models" / "graffworld_neighborhood.glb"
GITHUB_FILE_LIMIT = 100 * 1024 * 1024


def image_dimensions(data, mime_type):
    if mime_type == "image/png":
        if data[:8] != b"\x89PNG\r\n\x1a\n":
            raise AssertionError("Invalid PNG image data")
        return struct.unpack_from(">II", data, 16)
    if mime_type == "image/jpeg":
        if data[:2] != b"\xff\xd8":
            raise AssertionError("Invalid JPEG image data")
        offset = 2
        while offset < len(data):
            if data[offset] != 0xFF:
                offset += 1
                continue
            while offset < len(data) and data[offset] == 0xFF:
                offset += 1
            if offset >= len(data):
                break
            marker = data[offset]
            offset += 1
            if marker in {0xD8, 0xD9, *range(0xD0, 0xD8), 0x01}:
                continue
            segment_length = struct.unpack_from(">H", data, offset)[0]
            if marker in {0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF}:
                height, width = struct.unpack_from(">HH", data, offset + 3)
                return width, height
            offset += segment_length
    raise AssertionError(f"Unsupported image format: {mime_type}")


class UnderpassModelTests(unittest.TestCase):
    def test_texture_sizes_and_embedded_buffer_bounds(self):
        data = MODEL.read_bytes()
        magic, version, length = struct.unpack_from("<4sII", data)
        self.assertEqual((magic, version, length), (b"glTF", 2, len(data)))
        self.assertLess(len(data), GITHUB_FILE_LIMIT)
        json_size, json_type = struct.unpack_from("<I4s", data, 12)
        self.assertEqual(json_type, b"JSON")
        json_end = 20 + json_size
        document = json.loads(data[20:json_end])
        names = {node.get("name") for node in document["nodes"]}
        self.assertIn("UFO_Grassland", names)
        self.assertIn("graffshop", names)
        self.assertTrue({f"Flats2 | block {number}" for number in (1, 2)} <= names)
        building_names = [name.lower() for name in names]
        building_prefixes = ("shedplot", "substation2", "launderette", "garages", "arcade")
        self.assertTrue(all(any(name.startswith(prefix) for name in building_names) for prefix in building_prefixes))
        self.assertTrue(any(name == "substation" or name.startswith("substation.") for name in building_names))
        def contains_mesh(node_index):
            node = document["nodes"][node_index]
            return "mesh" in node or any(contains_mesh(child) for child in node.get("children", ()))

        for prefix in building_prefixes + ("substation",):
            candidates = [index for index, node in enumerate(document["nodes"])
                          if node.get("name", "").lower().startswith(prefix)]
            if prefix == "substation":
                candidates = [index for index in candidates
                              if document["nodes"][index]["name"].lower() == "substation"
                              or document["nodes"][index]["name"].lower().startswith("substation.")]
            self.assertTrue(any(contains_mesh(index) for index in candidates), prefix)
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
        for name in ("Image_0", "Image_0.001", "Image_0.003"):
            image = next(image for image in document["images"] if image.get("name") == name)
            view = document["bufferViews"][image["bufferView"]]
            start = view.get("byteOffset", 0)
            image_data = binary[start:start + view["byteLength"]]
            self.assertTrue(all(0 < dimension <= 4096
                                for dimension in image_dimensions(image_data, image["mimeType"])))
        for image in document["images"]:
            if image.get("mimeType") not in {"image/png", "image/jpeg"}:
                continue
            view = document["bufferViews"][image["bufferView"]]
            start = view.get("byteOffset", 0)
            self.assertLessEqual(max(image_dimensions(
                binary[start:start + view["byteLength"]], image["mimeType"])), 4096)

    def test_ground_material_uses_blender_textures_and_secondary_uvs(self):
        data = MODEL.read_bytes()
        json_size = struct.unpack_from("<I", data, 12)[0]
        document = json.loads(data[20:20 + json_size])
        node = next(node for node in document["nodes"] if node.get("name") == "Ground plane | grass at Z zero")
        primitive = document["meshes"][node["mesh"]]["primitives"][0]
        self.assertIn("TEXCOORD_1", primitive["attributes"])
        material = document["materials"][primitive["material"]]
        self.assertEqual(material["name"], "Cement Ground")
        pbr = material["pbrMetallicRoughness"]
        for entry in (pbr["baseColorTexture"], pbr["metallicRoughnessTexture"], material["normalTexture"]):
            self.assertEqual(entry["texCoord"], 1)
            image = document["images"][document["textures"][entry["index"]]["source"]]
            self.assertIn("PX_Cement_Ground_01_", image["name"])

    def test_environment_meshes_needed_by_navigation_and_paint_are_present(self):
        data = MODEL.read_bytes()
        json_size = struct.unpack_from("<I", data, 12)[0]
        document = json.loads(data[20:20 + json_size])
        names = {node.get("name", "").lower().replace(".", ""): node for node in document["nodes"]}
        for name in ("Tunnel floor", "Tunnel | concrete roof slab", "Grass cap | flat over tunnel roof",
                     "Grass bank | left slope", "Grass bank | right slope", "billboard",
                     "billboardwall", "billboardwall001", "billboardwall002", "geometry_0002"):
            self.assertIn(name.lower().replace(".", ""), names)
        for name in ("Tunnel | east wall", "Tunnel | west wall"):
            node = names[name.lower()]
            primitive = document["meshes"][node["mesh"]]["primitives"][0]
            self.assertIn("TEXCOORD_0", primitive["attributes"])


if __name__ == "__main__":
    unittest.main()
