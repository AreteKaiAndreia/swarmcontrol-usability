"""BROWSER-006: explicit source-only release, never copy the parent Android project."""
import hashlib
import json
from pathlib import Path
import shutil
import tempfile
import zipfile
import re

ROOT=Path(__file__).resolve().parents[1]
FILES=["streamlit_app.py","protocol.json","requirements.txt","package.json","package-lock.json",
       ".gitignore","README.md","THIRD_PARTY.md","VERIFICATION.md",".streamlit/config.toml"]
DIRECTORIES=["frontend","model_parts","static/fonts","static/licenses","static/speech","scripts","tests"]


def main():
    parent=ROOT / ".releases"
    parent.mkdir(exist_ok=True)
    release=Path(tempfile.mkdtemp(prefix="swarmcontrol-usability-v1-",dir=parent))
    destination=release / "source"
    destination.mkdir()
    sources=[ROOT / name for name in FILES]
    for directory in DIRECTORIES:
        sources.extend(path for path in (ROOT/directory).rglob("*")
                       if path.is_file() and "__pycache__" not in path.parts
                       and path.suffix not in {".pyc",".log"})
    manifest=[]
    for source in sorted(sources):
        if source.is_symlink():
            raise ValueError("Release source cannot be a symlink")
        relative=source.relative_to(ROOT)
        target=destination/relative
        target.parent.mkdir(exist_ok=True,parents=True)
        shutil.copyfile(source,target)
        data=target.read_bytes()
        if source.suffix in {".js",".py",".md",".json",".txt",".toml",".css"}:
            if re.search(rb"/(?:Users|home)/[A-Za-z0-9_.-]+/",data) or re.search(rb"-----BEGIN [A-Z ]*PRIVATE KEY-----",data):
                raise ValueError("Private path/material marker in release source: "+str(relative))
        manifest.append({"path":str(relative),"bytes":len(data),
                         "sha256":hashlib.sha256(data).hexdigest()})
    (destination/"release-manifest.json").write_text(json.dumps({"version":json.loads((ROOT/"protocol.json").read_text())["version"],"files":manifest},indent=2)+"\n")
    archive=release / "swarmcontrol-usability.zip"
    with zipfile.ZipFile(archive,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=1) as package:
        for path in sorted(destination.rglob("*")):
            if path.is_file():package.write(path,path.relative_to(destination))
    print(json.dumps({"source":str(destination),"archive":str(archive),
                      "files":len(manifest)+1,"bytes":sum(row["bytes"] for row in manifest)},indent=2))


if __name__=="__main__":
    main()
