import json
import re
import struct
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import quote, urljoin
from urllib.request import Request, urlopen

import server


class TracksEndpointTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.audio_dir = Path(self.directory.name)
        self.patch = patch.object(server, "AUDIO_DIR", self.audio_dir)
        self.patch.start()
        self.httpd = server.ThreadingHTTPServer(("127.0.0.1", 0), server.GraffworldHandler)
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()
        self.url = f"http://127.0.0.1:{self.httpd.server_port}/api/tracks"

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.thread.join()
        self.patch.stop()
        self.directory.cleanup()

    def test_lists_only_mp3_files_in_stable_order(self):
        for name in ("Z.MP3", "a #+%.mp3", "not-a-track.wav"):
            (self.audio_dir / name).write_bytes(b"test")
        (self.audio_dir / "directory.mp3").mkdir()
        with urlopen(self.url) as response:
            self.assertEqual(response.headers["Cache-Control"], "no-store")
            self.assertEqual(json.load(response), {"tracks": ["a #+%.mp3", "Z.MP3"]})

    def test_empty_and_unavailable_crate(self):
        with urlopen(self.url) as response:
            self.assertEqual(json.load(response), {"tracks": []})
        with patch.object(server, "AUDIO_DIR", self.audio_dir / "missing"):
            with self.assertRaises(HTTPError) as error:
                urlopen(self.url)
        self.assertEqual(error.exception.code, 500)
        error.exception.close()

    def test_static_manifest_matches_live_scan(self):
        for name in ("Z.MP3", "a #+%.mp3", "not-a-track.wav"):
            (self.audio_dir / name).write_bytes(b"test")
        manifest = server.export_track_manifest()
        with manifest.open(encoding="utf-8") as file:
            self.assertEqual(json.load(file), {"tracks": ["a #+%.mp3", "Z.MP3"]})
        with urlopen(self.url) as response:
            self.assertEqual(json.load(response), {"tracks": ["a #+%.mp3", "Z.MP3"]})

    def test_network_link_uses_running_server_port(self):
        url = f"http://127.0.0.1:{self.httpd.server_port}/api/network-info"
        with patch.object(server, "detect_local_ipv4", return_value="192.168.1.23"):
            with urlopen(url) as response:
                info = json.load(response)
        self.assertEqual(info["phoneUrl"], f"http://192.168.1.23:{self.httpd.server_port}/index.html")

    def test_extracted_modules_are_served_as_javascript(self):
        root = f"http://127.0.0.1:{self.httpd.server_port}"
        for name in ("world-environment.js", "poi-interactions.js", "characters-ai.js", "ui-hud.js",
                     "stylized-trees.js", "blip-graffiti-studio.js", "world-snapshot.mjs",
                     "estate-pigeons.js", "mobile-walk-controls.js", "walk-ladders.js"):
            with self.subTest(module=name), urlopen(f"{root}/src/{name}") as response:
                self.assertEqual(response.status, 200)
                self.assertIn("javascript", response.headers["Content-Type"])
                self.assertIn(b"export ", response.read())

    def test_generated_links_are_in_tools(self):
        links = self.audio_dir / "tools"
        with patch.object(server, "TOOLS_DIR", links), patch.object(server, "detect_local_ipv4", return_value="192.168.1.23"):
            server.write_network_links(12345)
        self.assertEqual((links / "iPhone_Link.txt").read_text(encoding="utf-8").strip(),
                         "http://192.168.1.23:12345/index.html")
        self.assertIn("http://127.0.0.1:12345/index.html",
                      (links / "Launch_PC.url").read_text(encoding="utf-8"))

    def test_module_graph_and_assets_resolve_under_a_static_subpath(self):
        class SubpathHandler(server.GraffworldHandler):
            def translate_path(self, path):
                return super().translate_path(path.removeprefix("/graffworld-ai"))

        httpd = server.ThreadingHTTPServer(("127.0.0.1", 0), SubpathHandler)
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            page_url = f"http://127.0.0.1:{httpd.server_port}/graffworld-ai/index.html"
            with urlopen(page_url) as response:
                html = response.read().decode("utf-8")
            self.assertIn("<title>Orbit Stray</title>", html)
            self.assertIn('<link rel="icon" href="./assets/ufo_badge.ico"', html)
            self.assertIn('<link rel="icon" href="./assets/ufo_badge.png"', html)
            self.assertIn('<link rel="apple-touch-icon" sizes="180x180" href="./assets/ufo_badge.png">', html)
            banner_url = "https://powrzx.github.io/graffworld-ai/assets/speed_dial_banner.png"
            self.assertIn(f'<meta property="og:image" content="{banner_url}">', html)
            self.assertIn(f'<meta name="twitter:image" content="{banner_url}">', html)
            self.assertIn('<meta name="twitter:card" content="summary_large_image">', html)
            self.assertIn('<div class="brand">Orbit Stray</div>', html)
            self.assertIn('src="./assets/ufo_badge.png" alt="Blip\'s Crashed UFO"', html)
            imports = re.findall(r"\bfrom\s+['\"](\./[^'\"]+)['\"]", html)
            pending = [urljoin(page_url, path) for path in imports]
            visited = set()
            while pending:
                url = pending.pop()
                if url in visited:
                    continue
                visited.add(url)
                with urlopen(url) as response:
                    self.assertIn("javascript", response.headers["Content-Type"])
                    module = response.read().decode("utf-8")
                pending.extend(urljoin(url, path) for path in
                               re.findall(r"\bfrom\s+['\"](\.{1,2}/[^'\"]+)['\"]", module))
            self.assertTrue(any(url.endswith("/src/stylized-trees.js") for url in visited))
            self.assertTrue(any(url.endswith("/vendor/BufferGeometryUtils.js") for url in visited))
            for path in ("assets/models/graffworld_neighborhood.glb", "assets/models/alien.glb",
                         "assets/models/binx.glb", "assets/models/chip.glb", "assets/models/ufo.glb",
                         "assets/audio/tracks.json", "assets/ufo_badge.ico", "assets/ufo_badge.png",
                         "assets/speed_dial_banner.png"):
                with urlopen(Request(urljoin(page_url, path), method="HEAD")) as response:
                    self.assertEqual(response.status, 200)
            with urlopen(urljoin(page_url, "assets/audio/tracks.json")) as response:
                tracks = json.load(response)["tracks"]
            self.assertTrue(tracks)
            for name in tracks:
                with urlopen(Request(urljoin(page_url, "assets/audio/" + quote(name)), method="HEAD")) as response:
                    self.assertEqual(response.status, 200)
            with urlopen(urljoin(page_url, "assets/ufo_badge.png")) as response:
                header = response.read(24)
            self.assertEqual(header[:8], b"\x89PNG\r\n\x1a\n")
            self.assertEqual(struct.unpack(">II", header[16:24]), (180, 180))
        finally:
            httpd.shutdown()
            httpd.server_close()
            thread.join()

    def test_unused_shop_model_is_not_required(self):
        with patch.object(server, "MODELS_DIR", self.audio_dir):
            missing = server.validate_asset_paths()
        self.assertIn(str(self.audio_dir / "graffworld_neighborhood.glb"), missing)
        self.assertNotIn(str(self.audio_dir / "shop.glb"), missing)


if __name__ == "__main__":
    unittest.main()
