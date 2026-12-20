import io
import json
import unittest
from unittest.mock import patch
from urllib.error import URLError

import server


class YouTubeSummaryTests(unittest.TestCase):
    def player_page(self, **details):
        player = {"videoDetails": {"videoId": "abcdefghijk", "title": "The night sky",
                                   "author": "Sky Lab", **details}}
        return "var ytInitialPlayerResponse = " + json.dumps(player) + ";"

    def test_description_is_bounded_and_video_id_is_checked(self):
        page = self.player_page(shortDescription="Astronomy observations from a backyard telescope. " * 10)
        with patch.object(server, "build_opener") as create:
            create.return_value.open.return_value.__enter__.return_value.read.return_value = page.encode()
            result = server.fetch_youtube_summary("abcdefghijk")
        self.assertEqual(result["source"], "description")
        self.assertEqual(result["videoId"], "abcdefghijk")
        self.assertIn("Astronomy observations", result["summary"])
        self.assertLessEqual(len(result["summary"]), 520)
        self.assertTrue(create.return_value.open.call_args.args[0].full_url.endswith("watch?v=abcdefghijk"))
        with self.assertRaises(ValueError):
            server.fetch_youtube_summary("../private")

    def test_caption_requests_are_restricted_to_the_same_video_on_youtube(self):
        player = {"videoDetails": {"videoId": "abcdefghijk", "title": "Cats", "author": "A"},
                  "captions": {"playerCaptionsTracklistRenderer": {"captionTracks": [
                      {"baseUrl": "https://evil.example/api/timedtext?v=abcdefghijk"},
                      {"baseUrl": "https://www.youtube.com/api/timedtext?v=abcdefghijk&lang=en"}]}}}
        page = ("ytInitialPlayerResponse = " + json.dumps(player) + ";").encode()
        captions = json.dumps({"events": [{"segs": [{"utf8": "Cats communicate with their ears."}]}]}).encode()
        with patch.object(server, "build_opener") as create:
            responses = [page, captions]
            create.return_value.open.return_value.__enter__.return_value.read.side_effect = responses
            result = server.fetch_youtube_summary("abcdefghijk")
        self.assertEqual(result["source"], "captions")
        self.assertIn("Cats communicate", result["summary"])
        self.assertEqual(create.return_value.open.call_count, 2)
        self.assertTrue(create.return_value.open.call_args.args[0].full_url.startswith(
            "https://www.youtube.com/api/timedtext?"))

    def test_unavailable_captions_fall_back_to_metadata(self):
        player = {"videoDetails": {"videoId": "abcdefghijk", "title": "Sky"},
                  "captions": {"playerCaptionsTracklistRenderer": {"captionTracks": [
                      {"baseUrl": "https://www.youtube.com/api/timedtext?v=abcdefghijk"}]}}}
        response = unittest.mock.MagicMock()
        response.__enter__.return_value.read.return_value = ("ytInitialPlayerResponse = " + json.dumps(player)).encode()
        with patch.object(server, "build_opener") as create:
            create.return_value.open.side_effect = [response, URLError("offline")]
            result = server.fetch_youtube_summary("abcdefghijk")
        self.assertEqual(result["source"], "metadata")

    def test_endpoint_rejects_unexpected_input(self):
        output = []
        handler = object.__new__(server.GraffworldHandler)
        handler.path = "/api/youtube-summary"
        body = json.dumps({"videoId": "abcdefghijk", "url": "https://evil.example"}).encode()
        handler.headers = {"Content-Length": str(len(body))}
        handler.rfile = io.BytesIO(body)
        handler._json = lambda status, payload: output.append((status, payload))
        with patch.object(server, "fetch_youtube_summary") as fetch:
            handler.do_POST()
        fetch.assert_not_called()
        self.assertEqual(output[0][0], 400)

    def test_endpoint_rejects_cross_origin_requests(self):
        output = []
        handler = object.__new__(server.GraffworldHandler)
        handler.path = "/api/youtube-summary"
        body = json.dumps({"videoId": "abcdefghijk"}).encode()
        handler.headers = {"Content-Length": str(len(body)), "Host": "127.0.0.1:8765",
                           "Origin": "https://another.example"}
        handler.rfile = io.BytesIO(body)
        handler._json = lambda status, payload: output.append((status, payload))
        with patch.object(server, "fetch_youtube_summary") as fetch:
            handler.do_POST()
        fetch.assert_not_called()
        self.assertEqual(output[0][0], 403)


if __name__ == "__main__":
    unittest.main()
