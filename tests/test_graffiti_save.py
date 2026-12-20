import json
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.request import Request, urlopen

import server


class GraffitiSaveTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        root = Path(self.temp.name)
        paths = {
            "SAVE_DIR": root,
            "GRAFFITI_DIR": root / "graffiti",
            "POLAROIDS_DIR": root / "polaroids",
            "BACKUP_DIR": root / "backups",
            "SAVE_FILE": root / "blip_save.json",
        }
        self.patch = patch.multiple(server, **paths)
        self.patch.start()
        self.httpd = server.ThreadingHTTPServer(("127.0.0.1", 0), server.GraffworldHandler)
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()
        self.url = f"http://127.0.0.1:{self.httpd.server_port}"

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        self.thread.join()
        self.patch.stop()
        self.temp.cleanup()

    def test_round_trip_all_surfaces_and_progress_without_browser_keys(self):
        images = {side: f"data:image/png;base64,{side}" for side in
                  ("east", "west", "billboard", "skate", "halfpipe", "funbox")}
        studio = {"xp": 9, "motifs": ["cat", "planet"], "lastWall": "east",
                  "placements": {"east": [0.2], "west": [0.8]}}
        payload = {"graffiti": images, "graffitiStudio": studio,
                   "localStorage": {"underpassNeeds": "{}", "underpassGraffiti:east": "old",
                                    "underpassGraffitiSkill": '{"xp":1}', "underpassGeminiKey": "session-only"}}
        request = Request(self.url + "/api/save", data=json.dumps(payload).encode(),
                          headers={"Content-Type": "application/json"}, method="POST")
        with urlopen(request) as response:
            self.assertTrue(json.load(response)["saved"])
        with urlopen(self.url + "/api/load") as response:
            loaded = json.load(response)["data"]
        self.assertEqual(loaded["graffiti"], images)
        self.assertEqual(loaded["graffitiStudio"], studio)
        self.assertEqual(loaded["localStorage"], {"underpassNeeds": "{}"})
        self.assertTrue(list(server.BACKUP_DIR.glob("blip_save-*.json")))

    def test_legacy_images_do_not_override_newer_json(self):
        server.ensure_save_folders()
        (server.GRAFFITI_DIR / "east.png").write_bytes(b"old")
        server.SAVE_FILE.write_text(json.dumps({"graffiti": {"east": "new"}}), encoding="utf-8")
        self.assertEqual(server.load_payload()["data"]["graffiti"]["east"], "new")
        server.SAVE_FILE.write_text("{}", encoding="utf-8")
        self.assertEqual(server.load_payload()["data"]["graffiti"]["east"], "data:image/png;base64,b2xk")

    def test_scrapbook_data_and_polaroid_file_round_trip(self):
        scrapbook = [{"dataUrl": "data:image/jpeg;base64,cGhvdG8=", "caption": "Estate", "timestamp": 1}]
        png = [{"dataUrl": "data:image/png;base64,cG5n", "caption": "Estate", "timestamp": 1,
                "visionNote": "A curious patch of sky."}]
        payload = {"localStorage": {"underpassScrapbook": json.dumps(scrapbook)}, "polaroids": png}
        request = Request(self.url + "/api/save", data=json.dumps(payload).encode(),
                          headers={"Content-Type": "application/json"}, method="POST")
        with urlopen(request) as response:
            self.assertTrue(json.load(response)["saved"])
        with urlopen(self.url + "/api/load") as response:
            loaded = json.load(response)["data"]
        self.assertEqual(json.loads(loaded["localStorage"]["underpassScrapbook"]), scrapbook)
        self.assertEqual(loaded["polaroids"], png)
        self.assertEqual([path.read_bytes() for path in server.POLAROIDS_DIR.glob("*.png")], [b"png"])

    def test_legacy_api_key_is_not_returned_by_load(self):
        server.ensure_save_folders()
        server.SAVE_FILE.write_text(
            json.dumps({"localStorage": {"underpassGeminiKey": "old", "underpassNeeds": "{}"}}),
            encoding="utf-8",
        )
        self.assertEqual(server.load_payload()["data"]["localStorage"], {"underpassNeeds": "{}"})

    def test_legacy_backups_are_moved_without_overwriting_existing_backups(self):
        legacy = Path(self.temp.name) / "old-backups"
        legacy.mkdir()
        (legacy / "old.json").write_text("old", encoding="utf-8")
        existing = server.BACKUP_DIR.parent / "legacy"
        existing.mkdir()
        (existing / "old.json").write_text("existing", encoding="utf-8")
        with patch.object(server, "LEGACY_BACKUP_DIR", legacy):
            server.migrate_legacy_backups()
        self.assertFalse(legacy.exists())
        self.assertEqual((existing / "old.json").read_text(encoding="utf-8"), "existing")
        self.assertEqual((server.BACKUP_DIR.parent / "legacy-1" / "old.json").read_text(encoding="utf-8"), "old")


if __name__ == "__main__":
    unittest.main()
