from __future__ import annotations

import argparse
import base64
import binascii
import html
import json
import mimetypes
import os
import re
import threading
import socket
import time
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from http.client import HTTPException
from pathlib import Path
from urllib.parse import unquote, urlparse, parse_qs, urlencode
from urllib.request import Request, urlopen, build_opener, HTTPRedirectHandler


APP_DIR = Path(__file__).resolve().parent
ASSETS_DIR = APP_DIR / "assets"
MODELS_DIR = ASSETS_DIR / "models"
AUDIO_DIR = ASSETS_DIR / "audio"
TOOLS_DIR = APP_DIR / "tools"
SAVE_DIR = APP_DIR / "saves"
GRAFFITI_DIR = SAVE_DIR / "graffiti"
POLAROIDS_DIR = SAVE_DIR / "polaroids"
BACKUP_DIR = APP_DIR / "backups" / "server"
LEGACY_BACKUP_DIR = SAVE_DIR / "backups"
SAVE_FILE = SAVE_DIR / "blip_save.json"
COSMIC_FEED_FILE = SAVE_DIR / "cosmic_feed.json"
MAX_REQUEST_BYTES = 100 * 1024 * 1024
COSMIC_FEED_INTERVAL = 12 * 60 * 60
COSMIC_FEED_FALLBACK = (
    ("Moonlight", "The Moon shines by reflecting sunlight."),
    ("Ocean world", "Earth's oceans cover most of its surface."),
    ("A long journey", "Sunlight takes about eight minutes to reach Earth."),
    ("Planetary neighbours", "The planets in our solar system orbit the Sun."),
    ("A changing sky", "Earth's rotation makes stars appear to move across the night sky."),
    ("A ringed world", "Saturn's rings are made mostly of pieces of ice."),
)


def fetch_cosmic_feed(now: datetime) -> list[dict]:
    url = ("https://" + "api.wikimedia.org/feed/v1/wikipedia/en/onthisday/selected/"
           + f"{now.month:02d}/{now.day:02d}")
    request = Request(url, headers={"Accept": "application/json",
                                  "User-Agent": "OrbitStray/1.0 (local educational game)"})
    with urlopen(request, timeout=8) as response:
        raw = response.read(1024 * 1024 + 1)
    if len(raw) > 1024 * 1024:
        raise ValueError("Cosmic feed response is too large")
    payload = json.loads(raw.decode("utf-8"))
    if not isinstance(payload, dict) or not isinstance(payload.get("selected"), list):
        raise ValueError("Cosmic feed response has no selected events")
    excluded = re.compile(
        r"\b(?:war|battle|killed|killing|death|dead|died|murder|massacre|execution|"
        r"assassinat\w*|bomb\w*|attack\w*|terror\w*|genocide|suicide|disaster|"
        r"earthquake|crash\w*|violence|violent|slavery|slave\w*)\b", re.IGNORECASE)
    items = []
    seen = set()
    for event in payload["selected"]:
        if not isinstance(event, dict) or not isinstance(event.get("text"), str):
            continue
        year = event.get("year")
        if not isinstance(year, int) or isinstance(year, bool) or not 1 <= year <= 9999:
            continue
        text = re.sub(r"<[^>]*>", "", html.unescape(event["text"]))
        text = " ".join(text.split()).encode("utf-8", errors="replace").decode("utf-8")
        if len(text) < 20 or excluded.search(text):
            continue
        text = text[:280].rsplit(" ", 1)[0] if len(text) > 280 else text
        slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:80]
        identifier = f"{now.month:02d}-{now.day:02d}-{year}-{slug}"
        if not slug or identifier in seen:
            continue
        seen.add(identifier)
        items.append({"id": identifier, "title": f"{year} · {text[:65]}",
                      "summary": text, "kind": "on_this_day", "year": year})
        if len(items) == 8:
            break
    if len(items) < 5:
        raise ValueError("Cosmic feed did not contain enough suitable events")
    return items


class CosmicFeedCache:
    def __init__(self, path: Path, fetcher=fetch_cosmic_feed, clock=time.time):
        self.path = path
        self.fetcher = fetcher
        self.clock = clock
        self.lock = threading.Lock()
        self.state = None
        self.refreshing = False

    def _fallback(self) -> dict:
        return {"source": "curated", "date": "", "updatedAt": 0, "lastAttempt": None,
                "items": [{"id": f"cosmic-{index}", "title": title, "summary": summary,
                           "kind": "cosmic"} for index, (title, summary) in enumerate(COSMIC_FEED_FALLBACK)]}

    def _load(self) -> dict:
        def valid_timestamp(value):
            return (isinstance(value, (int, float)) and not isinstance(value, bool)
                    and 0 <= value < 1e15)

        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
            if not isinstance(data, dict) or data.get("source") not in ("wikimedia", "curated"):
                raise ValueError("Invalid feed source")
            if ("lastAttempt" not in data or not isinstance(data.get("date"), str) or
                not valid_timestamp(data.get("updatedAt")) or
                not (data.get("lastAttempt") is None or valid_timestamp(data["lastAttempt"])) or
                not isinstance(data.get("items"), list) or not 5 <= len(data["items"]) <= 8 or
                not all(isinstance(item, dict) and
                        all(isinstance(item.get(key), str) and 0 < len(item[key]) <= limit
                            for key, limit in (("id", 100), ("title", 100), ("summary", 280))) and
                        (item.get("kind") == "cosmic" or item.get("kind") == "on_this_day" and
                         isinstance(item.get("year"), int) and not isinstance(item["year"], bool) and
                         1 <= item["year"] <= 9999) for item in data["items"])):
                raise ValueError("Invalid feed cache")
            return data
        except FileNotFoundError:
            return self._fallback()
        except (OSError, UnicodeDecodeError, json.JSONDecodeError, ValueError) as error:
            print(f"Cosmic feed cache unavailable: {error}", flush=True)
            return self._fallback()

    def _refresh(self, attempted_at: float) -> None:
        try:
            try:
                date = datetime.fromtimestamp(attempted_at, tz=timezone.utc)
                items = self.fetcher(date)
                result = {"source": "wikimedia", "date": date.strftime("%Y-%m-%d"),
                          "updatedAt": attempted_at, "lastAttempt": attempted_at, "items": items}
            except (OSError, ValueError, HTTPException, OverflowError, RecursionError) as error:
                print(f"Cosmic feed refresh unavailable: {error}", flush=True)
                with self.lock:
                    result = dict(self.state)
            try:
                atomic_write(self.path, json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
            except OSError as error:
                print(f"Cosmic feed cache could not be saved: {error}", flush=True)
            with self.lock:
                self.state = result
        finally:
            with self.lock:
                self.refreshing = False

    def get(self) -> dict:
        with self.lock:
            if self.state is None:
                self.state = self._load()
            now = self.clock()
            if not self.refreshing and (self.state["lastAttempt"] is None or
                                        now - self.state["lastAttempt"] >= COSMIC_FEED_INTERVAL):
                self.refreshing = True
                self.state = {**self.state, "lastAttempt": now}
                try:
                    threading.Thread(target=self._refresh, args=(now,), daemon=True).start()
                except RuntimeError as error:
                    self.refreshing = False
                    print(f"Cosmic feed refresh could not start: {error}", flush=True)
            return dict(self.state)


cosmic_feed_cache = CosmicFeedCache(COSMIC_FEED_FILE)
youtube_summary_slots = threading.BoundedSemaphore(3)

class NoVideoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch_youtube_summary(video_id: str) -> dict:
    if not isinstance(video_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id):
        raise ValueError("Invalid YouTube video ID")
    opener = build_opener(NoVideoRedirects())

    def read_url(url, limit):
        request = Request(url, headers={"User-Agent": "OrbitStray/1.0", "Accept": "text/html,application/json"})
        with opener.open(request, timeout=6) as response:
            data = response.read(limit + 1)
        if len(data) > limit:
            raise ValueError("YouTube response is too large")
        return data.decode("utf-8")

    page = read_url("https://www.youtube.com/watch?v=" + video_id, 2 * 1024 * 1024)
    match = re.search(r'\bytInitialPlayerResponse\s*=\s*', page)
    if not match:
        raise ValueError("Public video metadata is unavailable")
    player, _ = json.JSONDecoder().raw_decode(page, match.end())
    if not isinstance(player, dict) or not isinstance(player.get("videoDetails"), dict):
        raise ValueError("Public video details are unavailable")
    details = player["videoDetails"]
    if details.get("videoId") != video_id:
        raise ValueError("YouTube returned a different video")
    title = " ".join(str(details.get("title") or "").split())[:200]
    author = " ".join(str(details.get("author") or "").split())[:120]
    if not title:
        raise ValueError("Public video title is unavailable")
    description = details.get("shortDescription")
    content = " ".join(description.split()) if isinstance(description, str) else ""
    source = "description" if content else "metadata"
    if not content:
        captions = player.get("captions")
        renderer = captions.get("playerCaptionsTracklistRenderer") if isinstance(captions, dict) else None
        tracks = renderer.get("captionTracks") if isinstance(renderer, dict) else None
        if isinstance(tracks, list):
            for track in tracks[:10]:
                base = track.get("baseUrl") if isinstance(track, dict) else None
                if not isinstance(base, str) or len(base) > 4000:
                    continue
                parsed = urlparse(base)
                query = parse_qs(parsed.query)
                if (parsed.scheme != "https" or parsed.netloc != "www.youtube.com" or
                    parsed.path != "/api/timedtext" or query.get("v") != [video_id]):
                    continue
                try:
                    query["fmt"] = ["json3"]
                    body = json.loads(read_url("https://www.youtube.com/api/timedtext?" +
                                               urlencode(query, doseq=True), 256 * 1024))
                    events = body.get("events", []) if isinstance(body, dict) else []
                    words = []
                    for event in events[:100]:
                        segments = event.get("segs", []) if isinstance(event, dict) else []
                        if isinstance(segments, list):
                            words.extend(segment["utf8"] for segment in segments[:40]
                                         if isinstance(segment, dict) and isinstance(segment.get("utf8"), str))
                    content = " ".join(" ".join(words).split())
                    if content:
                        source = "captions"
                        break
                except (OSError, ValueError, HTTPException, UnicodeDecodeError) as error:
                    print(f"Public video captions unavailable: {error}", flush=True)
    summary = f'The video is titled "{title}"' + (f" by {author}." if author else ".")
    excerpt = ""
    if content:
        sentences = re.split(r"(?<=[.!?])\s+", content)
        excerpt = " ".join(sentences[:2])[:300].strip()
        if len(content) > len(excerpt) and excerpt[-1] not in ".!?":
            excerpt = excerpt.rsplit(" ", 1)[0] + "..."
        summary += f" Its public {source} says: {excerpt}"
    else:
        summary += " No public description or captions were available."
    return {"videoId": video_id, "title": title, "author": author, "summary": summary[:520],
            "source": source, "excerpt": excerpt}


def ensure_save_folders() -> None:
    for folder in (SAVE_DIR, GRAFFITI_DIR, POLAROIDS_DIR, BACKUP_DIR):
        folder.mkdir(parents=True, exist_ok=True)


def migrate_legacy_backups() -> None:
    if not LEGACY_BACKUP_DIR.exists():
        return
    destination = BACKUP_DIR.parent / "legacy"
    suffix = 1
    while destination.exists():
        destination = BACKUP_DIR.parent / f"legacy-{suffix}"
        suffix += 1
    LEGACY_BACKUP_DIR.rename(destination)


def decode_data_url(value: object) -> bytes:
    if not isinstance(value, str) or "," not in value:
        raise ValueError("Invalid data URL")
    header, encoded = value.split(",", 1)
    if not header.startswith("data:image/"):
        raise ValueError("Only image data URLs are accepted")
    return base64.b64decode(encoded, validate=True)


def atomic_write(path: Path, content: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(f".{path.name}.{os.getpid()}.{threading.get_ident()}.tmp")
    temp.write_bytes(content)
    os.replace(temp, path)


def safe_timestamp(value: object) -> str:
    if isinstance(value, (int, float)):
        try:
            return datetime.fromtimestamp(value / 1000, tz=timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
        except (OverflowError, OSError, ValueError):
            pass
    if isinstance(value, str) and re.fullmatch(r"[0-9A-Za-z_-]+", value):
        return value[:40]
    return datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")


def detect_local_ipv4() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.connect(("8.8.8.8", 80))
            address = probe.getsockname()[0]
            if address and not address.startswith("127."):
                return address
    except OSError:
        pass
    try:
        return socket.gethostbyname(socket.gethostname())
    except OSError:
        return "127.0.0.1"


def network_urls(port: int = 8765) -> dict:
    local_ip = detect_local_ipv4()
    return {
        "pcUrl": f"http://127.0.0.1:{port}/index.html",
        "phoneUrl": f"http://{local_ip}:{port}/index.html",
        "localIp": local_ip
    }


def write_network_links(port: int = 8765) -> None:
    urls = network_urls(port)
    TOOLS_DIR.mkdir(parents=True, exist_ok=True)
    (TOOLS_DIR / "iPhone_Link.txt").write_text(urls["phoneUrl"] + "\n", encoding="utf-8")
    (TOOLS_DIR / "Launch_PC.url").write_text(
        "[InternetShortcut]\nURL=" + urls["pcUrl"] + "\n",
        encoding="utf-8"
    )


def validate_asset_paths() -> list[str]:
    missing = []
    for name in ("alien.glb","binx.glb","chip.glb","graffworld_neighborhood.glb","ufo.glb","billboard.glb"):
        if not (MODELS_DIR / name).exists():
            missing.append(str(MODELS_DIR / name))
    return missing


def list_audio_tracks() -> list[str]:
    return sorted(
        (entry.name for entry in AUDIO_DIR.iterdir()
         if entry.is_file() and entry.suffix.lower() == ".mp3"),
        key=lambda name: (name.casefold(), name),
    )


def export_track_manifest() -> Path:
    manifest = AUDIO_DIR / "tracks.json"
    content = json.dumps({"tracks": list_audio_tracks()}, ensure_ascii=False, indent=2) + "\n"
    atomic_write(manifest, content.encode("utf-8"))
    return manifest


def save_payload(payload: dict) -> None:
    ensure_save_folders()
    saved = prune_save_payload(payload)
    saved["savedAt"] = datetime.now(timezone.utc).isoformat()
    atomic_write(SAVE_FILE, json.dumps(saved, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    create_backup()

    polaroids = payload.get("polaroids")
    if isinstance(polaroids, list):
        for index, photo in enumerate(polaroids):
            if not isinstance(photo, dict):
                continue
            try:
                content = decode_data_url(photo.get("dataUrl"))
            except (ValueError, binascii.Error):
                continue
            timestamp = safe_timestamp(photo.get("timestamp"))
            atomic_write(POLAROIDS_DIR / f"polaroid-{timestamp}-{index + 1}.png", content)


def create_backup() -> None:
    if not SAVE_FILE.exists():
        return
    ensure_save_folders()
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    backup = BACKUP_DIR / f"blip_save-{stamp}.json"
    atomic_write(backup, SAVE_FILE.read_bytes())
    backups = sorted(BACKUP_DIR.glob("blip_save-*.json"), key=lambda path: path.name)
    for old_backup in backups[:-5]:
        old_backup.unlink(missing_ok=True)


def prune_save_payload(payload: dict) -> dict:
    saved = dict(payload)
    snapshot = saved.get("localStorage")
    if not isinstance(snapshot, dict):
        return saved
    snapshot = dict(snapshot)
    for key, value in list(snapshot.items()):
        if key in ("underpassGeminiKey", "underpassGraffitiSkill") or key.startswith("underpassGraffiti:"):
            del snapshot[key]
            continue
        if not isinstance(value, str):
            continue
        try:
            parsed = json.loads(value)
        except json.JSONDecodeError:
            continue
        if key == "underpassDiary" and isinstance(parsed, list):
            snapshot[key] = json.dumps(parsed[-50:], ensure_ascii=False, separators=(",", ":"))
        elif key == "underpassEarthResearch" and isinstance(parsed, list):
            snapshot[key] = json.dumps(parsed[-30:], ensure_ascii=False, separators=(",", ":"))
        elif key == "underpassAlienMemory" and isinstance(parsed, dict):
            learned = parsed.get("learned")
            if isinstance(learned, list):
                deduped = []
                seen = set()
                for entry in learned:
                    identifier = entry.get("id") if isinstance(entry, dict) else None
                    if identifier and identifier in seen:
                        continue
                    if identifier:
                        seen.add(identifier)
                    deduped.append(entry)
                parsed["learned"] = deduped[-24:]
            snapshot[key] = json.dumps(parsed, ensure_ascii=False, separators=(",", ":"))
    saved["localStorage"] = snapshot
    return saved


def read_data_url(path: Path) -> str:
    content = path.read_bytes()
    mime = mimetypes.guess_type(path.name)[0] or "image/png"
    return f"data:{mime};base64,{base64.b64encode(content).decode('ascii')}"


def load_payload() -> dict:
    if not SAVE_FILE.exists():
        return {"exists": False}
    try:
        data = json.loads(SAVE_FILE.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError):
        return {"exists": False}
    if not isinstance(data, dict):
        return {"exists": False}
    if isinstance(data.get("localStorage"), dict):
        data["localStorage"].pop("underpassGeminiKey", None)
    graffiti = dict(data.get("graffiti")) if isinstance(data.get("graffiti"), dict) else {}
    for side in ("east", "west", "billboard"):
        path = GRAFFITI_DIR / f"{side}.png"
        if side not in graffiti and path.exists():
            graffiti[side] = read_data_url(path)
    if graffiti:
        data["graffiti"] = graffiti
    return {"exists": True, "data": data}


class GraffworldHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(APP_DIR), **kwargs)

    def _json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        path = unquote(urlparse(self.path).path)
        if path == "/api/load":
            try:
                self._json(200, load_payload())
            except Exception as error:
                self._json(200, {"exists": False, "error": str(error)})
            return
        if path == "/api/network-info":
            self._json(200, network_urls(self.server.server_port))
            return
        if path == "/api/cosmic-feed":
            self._json(200, cosmic_feed_cache.get())
            return
        if path == "/api/tracks":
            try:
                self._json(200, {"tracks": list_audio_tracks()})
            except OSError as error:
                print(f"Could not scan audio crate: {error}", flush=True)
                self._json(500, {"error": "Could not scan audio crate"})
            return
        super().do_GET()

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_POST(self) -> None:
        path = unquote(urlparse(self.path).path)
        if path not in ("/api/save", "/api/youtube-summary"):
            self._json(404, {"error": "Not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            limit = 1024 if path == "/api/youtube-summary" else MAX_REQUEST_BYTES
            if length <= 0 or length > limit:
                raise ValueError("Invalid request size")
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(payload, dict):
                raise ValueError("Save payload must be a JSON object")
            if path == "/api/youtube-summary":
                if set(payload) != {"videoId"}:
                    raise ValueError("Only a YouTube video ID is accepted")
                origin = self.headers.get("Origin")
                if origin:
                    parsed_origin = urlparse(origin)
                    if (parsed_origin.scheme not in ("http", "https") or
                        parsed_origin.netloc != self.headers.get("Host") or parsed_origin.path):
                        self._json(403, {"error": "Cross-origin video requests are not allowed"})
                        return
                if not youtube_summary_slots.acquire(blocking=False):
                    self._json(503, {"error": "Video summaries are busy"})
                    return
                try:
                    self._json(200, fetch_youtube_summary(payload["videoId"]))
                except (OSError, HTTPException, UnicodeDecodeError) as error:
                    print(f"Public video summary unavailable: {error}", flush=True)
                    self._json(502, {"error": "Public video summary unavailable"})
                finally:
                    youtube_summary_slots.release()
                return
            save_payload(payload)
            self._json(200, {"saved": True, "path": str(SAVE_FILE)})
        except Exception as error:
            self._json(400, {"saved": False, "error": str(error)})

    def log_message(self, format_string: str, *args) -> None:
        print(f"{self.address_string()} - {format_string % args}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Graffworld local file-save server")
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--export-tracks", action="store_true", help="Update the static-hosting MP3 manifest and exit")
    args = parser.parse_args()
    if args.export_tracks:
        print(f"Track manifest written to {export_track_manifest()}")
        return
    ensure_save_folders()
    migrate_legacy_backups()
    write_network_links(args.port)
    missing_assets = validate_asset_paths()
    if missing_assets:
        print("Missing assets:")
        for path in missing_assets:
            print(f"  {path}")
    create_backup()
    server = ThreadingHTTPServer((args.host, args.port), GraffworldHandler)
    local_ip = detect_local_ipv4()
    print(f"Graffworld server on http://{args.host}:{args.port}")
    print(f"iPhone URL: http://{local_ip}:{args.port}/index.html")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
