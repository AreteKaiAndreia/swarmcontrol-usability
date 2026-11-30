"""BROWSER-003 / ASR-014: hash-checked public model assets, no downloader."""
from __future__ import annotations
import hashlib
import json
import os
from pathlib import Path


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def restore_models(root: Path) -> list[dict]:
    manifest = json.loads((root / "model_parts/manifest.json").read_text())
    dest = root / "static/models"
    dest.mkdir(parents=True, exist_ok=True)
    catalog = []
    for model in manifest["models"]:
        filename = model["id"] + ".tar.gz"
        output = dest / filename
        if not output.exists() or sha256(output) != model["sha256"]:
            staging = output.with_suffix(".pending")
            try:
                with staging.open("wb") as target:
                    for part in model["parts"]:
                        source = root / "model_parts" / part["file"]
                        if source.parent != root / "model_parts" or sha256(source) != part["sha256"]:
                            raise ValueError("Model part integrity check failed: " + part["file"])
                        with source.open("rb") as stream:
                            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                                target.write(chunk)
                if sha256(staging) != model["sha256"]:
                    raise ValueError("Assembled model integrity check failed: " + model["id"])
                os.replace(staging, output)
            finally:
                staging.unlink(missing_ok=True)
        catalog.append({k: model[k] for k in ("id", "label", "sha256", "bytes")})
        catalog[-1]["url"] = "app/static/models/" + filename + "?v=" + model["sha256"][:16]
    return catalog
