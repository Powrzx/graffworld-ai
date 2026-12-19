import json
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import urlopen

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
        for name in ("world-environment.js", "poi-interactions.js", "characters-ai.js", "ui-hud.js"):
            with self.subTest(module=name), urlopen(f"{root}/{name}") as response:
                self.assertEqual(response.status, 200)
                self.assertIn("javascript", response.headers["Content-Type"])
                self.assertIn(b"export function", response.read())

    def test_unused_shop_model_is_not_required(self):
        with patch.object(server, "MODELS_DIR", self.audio_dir):
            missing = server.validate_asset_paths()
        self.assertIn(str(self.audio_dir / "underpass.glb"), missing)
        self.assertNotIn(str(self.audio_dir / "shop.glb"), missing)


if __name__ == "__main__":
    unittest.main()
