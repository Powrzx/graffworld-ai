import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import server


class ZineSaveTests(unittest.TestCase):
    def test_archive_round_trips_through_save_file(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            paths = {
                "SAVE_DIR": root,
                "GRAFFITI_DIR": root / "graffiti",
                "POLAROIDS_DIR": root / "polaroids",
                "BACKUP_DIR": root / "backups",
                "SAVE_FILE": root / "blip_save.json",
            }
            zines = {"version": 1, "nextIssue": 2, "lastPublishedAt": 1000,
                     "pending": None, "archive": [{"number": 1}], "latestArt": ""}
            with patch.multiple(server, **paths):
                server.save_payload({"localStorage": {"underpassEstateZines": json.dumps(zines)}})
                restored = server.load_payload()["data"]["localStorage"]["underpassEstateZines"]
            self.assertEqual(json.loads(restored), zines)


if __name__ == "__main__":
    unittest.main()
