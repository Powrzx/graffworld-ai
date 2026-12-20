import json
import tempfile
import threading
import time
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch
from urllib.error import URLError

import server


class Response:
    def __init__(self, value):
        self.value = value

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        pass

    def read(self, _limit):
        return self.value


def wait_for_refresh(cache):
    deadline = time.monotonic() + 2
    while time.monotonic() < deadline:
        with cache.lock:
            if not cache.refreshing:
                return
        time.sleep(0.005)
    raise AssertionError("Cosmic feed worker did not finish")


class CosmicFeedTests(unittest.TestCase):
    def test_wikimedia_events_are_bounded_clean_and_dated(self):
        events = [{"year": 1950 + index,
                   "text": f"Researchers published a notable astronomy discovery number {index}."}
                  for index in range(10)]
        events.insert(0, {"year": 1940, "text": "A violent battle caused many deaths."})
        events.insert(1, {"year": 1950, "text": "Researchers published a notable astronomy discovery number 0."})
        payload = json.dumps({"selected": events}).encode()
        with patch.object(server, "urlopen", return_value=Response(payload)) as request:
            result = server.fetch_cosmic_feed(datetime(2026, 5, 3, tzinfo=timezone.utc))
        self.assertEqual(len(result), 8)
        self.assertEqual(len({item["id"] for item in result}), 8)
        self.assertTrue(all(item["kind"] == "on_this_day" and len(item["summary"]) <= 280 for item in result))
        self.assertTrue(all("battle" not in item["summary"] for item in result))
        self.assertTrue(request.call_args.args[0].full_url.endswith("/selected/05/03"))
        self.assertEqual(request.call_args.kwargs["timeout"], 8)

    def test_background_refresh_is_nonblocking_single_flight_and_persistent(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "cosmic_feed.json"
            started, release = threading.Event(), threading.Event()
            calls = []

            def fetcher(date):
                calls.append(date)
                started.set()
                if not release.wait(2):
                    raise TimeoutError("test timed out")
                return [{"id": f"event-{index}", "title": f"Event {index}",
                         "summary": "An astronomy event was recorded.", "kind": "on_this_day", "year": 1962}
                        for index in range(5)]

            cache = server.CosmicFeedCache(path, fetcher=fetcher, clock=lambda: 1800000000)
            first = cache.get()
            self.assertTrue(started.wait(1))
            self.assertEqual(first["source"], "curated")
            for _ in range(5):
                self.assertEqual(cache.get()["source"], "curated")
            self.assertEqual(len(calls), 1)
            release.set()
            wait_for_refresh(cache)
            self.assertEqual(cache.get()["source"], "wikimedia")
            self.assertEqual(json.loads(path.read_text(encoding="utf-8"))["items"][0]["id"], "event-0")
            reopened = server.CosmicFeedCache(path, fetcher=fetcher, clock=lambda: 1800000001)
            self.assertEqual(reopened.get()["source"], "wikimedia")
            self.assertEqual(len(calls), 1)

    def test_offline_fallback_and_retry_are_rate_limited_across_restart(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "cosmic_feed.json"
            now = [1800000000]
            calls = []

            def offline(_date):
                calls.append(1)
                raise URLError("offline")

            cache = server.CosmicFeedCache(path, fetcher=offline, clock=lambda: now[0])
            self.assertEqual(len(cache.get()["items"]), 6)
            wait_for_refresh(cache)
            self.assertEqual(cache.get()["source"], "curated")
            self.assertEqual(len(calls), 1)
            reopened = server.CosmicFeedCache(path, fetcher=offline, clock=lambda: now[0])
            reopened.get()
            self.assertEqual(len(calls), 1)
            now[0] += server.COSMIC_FEED_INTERVAL
            reopened.get()
            wait_for_refresh(reopened)
            self.assertEqual(len(calls), 2)

    def test_expired_history_is_retained_and_dated_when_refresh_fails(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "cosmic_feed.json"
            previous = {"source": "wikimedia", "date": "2026-05-03",
                        "updatedAt": 1000, "lastAttempt": 1000,
                        "items": [{"id": f"old-{index}", "title": f"Event {index}",
                                   "summary": "An astronomy event was recorded.",
                                   "kind": "on_this_day", "year": 1962} for index in range(5)]}
            path.write_text(json.dumps(previous), encoding="utf-8")
            def offline(_date):
                raise URLError("offline")
            cache = server.CosmicFeedCache(path, fetcher=offline, clock=lambda: 50000)
            self.assertEqual(cache.get()["date"], "2026-05-03")
            wait_for_refresh(cache)
            restored = json.loads(path.read_text(encoding="utf-8"))
            self.assertEqual(restored["date"], "2026-05-03")
            self.assertEqual(restored["items"], previous["items"])
            self.assertEqual(restored["lastAttempt"], 50000)

    def test_endpoint_returns_cached_feed(self):
        output = []
        handler = object.__new__(server.GraffworldHandler)
        handler.path = "/api/cosmic-feed?test=1"
        handler._json = lambda status, payload: output.append((status, payload))
        with patch.object(server.cosmic_feed_cache, "get", return_value={"items": []}) as get:
            handler.do_GET()
        get.assert_called_once_with()
        self.assertEqual(output, [(200, {"items": []})])

    def test_epoch_zero_is_still_rate_limited(self):
        with tempfile.TemporaryDirectory() as temporary:
            calls = []
            def offline(_date):
                calls.append(1)
                raise URLError("offline")
            cache = server.CosmicFeedCache(Path(temporary) / "feed.json", fetcher=offline, clock=lambda: 0)
            cache.get()
            wait_for_refresh(cache)
            cache.get()
            self.assertEqual(len(calls), 1)


if __name__ == "__main__":
    unittest.main()
