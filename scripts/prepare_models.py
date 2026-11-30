"""Repackage the two existing, pinned APK model archives without changing weights."""
import gzip
import hashlib
import io
import json
from pathlib import Path
import tarfile
import zipfile
from scripts.models import sha256

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parent / "plugin/.local/model-assets/asr"
MODELS = [
    ("vosk-model-small-en-us-0.15", "Small English 0.15 · 41 MB",
     "30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498"),
    ("vosk-model-en-us-0.22-lgraph", "English 0.22-lgraph · 131 MB",
     "d9838b4aaa82a75c4a17f5aca300eaca129aaab2a7cbf951bafbb500eb9c4334"),
]


def main():
    models = []
    parts_dir = ROOT / "model_parts"
    parts_dir.mkdir(exist_ok=True)
    for ident, label, expected in MODELS:
        original = SOURCE / (ident + ".zip")
        if sha256(original) != expected:
            raise ValueError("Original APK model checksum mismatch: " + ident)
        packed = ROOT / "static/models" / (ident + ".tar.gz")
        packed.parent.mkdir(exist_ok=True, parents=True)
        with zipfile.ZipFile(original) as source, packed.open("wb") as output:
            with gzip.GzipFile(filename="", fileobj=output, mode="wb", mtime=0) as compressed:
                with tarfile.open(fileobj=compressed, mode="w|") as target:
                    # Vosk's WASM archive helper requires explicit directory
                    # headers; Android ZIP extraction creates these implicitly.
                    directories = {"model"}
                    for item in source.infolist():
                        relative = Path(item.filename)
                        if relative.parts[0] != ident or ".." in relative.parts:
                            raise ValueError("Unsafe model archive path")
                        mapped = Path("model", *relative.parts[1:])
                        directories.update(str(parent) for parent in mapped.parents if str(parent) != ".")
                        if item.is_dir():
                            directories.add(str(mapped))
                    for directory in sorted(directories, key=lambda value: (value.count("/"), value)):
                        entry = tarfile.TarInfo(directory + "/")
                        entry.type = tarfile.DIRTYPE
                        entry.mode = 0o755
                        entry.mtime = 0
                        target.addfile(entry)
                    for item in sorted(source.infolist(), key=lambda info: info.filename):
                        if item.is_dir():
                            continue
                        relative = Path(item.filename)
                        if relative.parts[0] != ident or ".." in relative.parts:
                            raise ValueError("Unsafe model archive path")
                        data = source.read(item)
                        entry = tarfile.TarInfo("model/" + str(Path(*relative.parts[1:])))
                        entry.size = len(data)
                        entry.mode = 0o644
                        entry.mtime = 0
                        target.addfile(entry, io.BytesIO(data))
        parts = []
        # Each file fits GitHub's browser upload limit; Git LFS is unnecessary.
        with packed.open("rb") as stream:
            index = 0
            while chunk := stream.read(20 * 1024 * 1024):
                name = ident + ".part" + str(index).zfill(2)
                (parts_dir / name).write_bytes(chunk)
                parts.append({"file": name, "sha256": hashlib.sha256(chunk).hexdigest()})
                index += 1
        models.append({"id": ident, "label": label, "bytes": packed.stat().st_size,
                       "sha256": sha256(packed), "original_zip_sha256": expected,
                       "parts": parts, "license": "Apache-2.0",
                       "source": "https://alphacephei.com/vosk/models"})
        print("Prepared public model:", ident, packed.stat().st_size, "bytes")
    (parts_dir / "manifest.json").write_text(json.dumps({"version": 1, "models": models}, indent=2) + "\n")


if __name__ == "__main__":
    main()
