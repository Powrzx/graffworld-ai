from __future__ import annotations

import argparse
import base64
import binascii
import json
import mimetypes
import os
import re
import threading
import socket
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse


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
MAX_REQUEST_BYTES = 100 * 1024 * 1024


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
        if path != "/api/save":
            self._json(404, {"error": "Not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > MAX_REQUEST_BYTES:
                raise ValueError("Invalid request size")
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(payload, dict):
                raise ValueError("Save payload must be a JSON object")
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
