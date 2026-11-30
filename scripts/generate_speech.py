"""BROWSER-003/006: author the finite voice bank locally; never run on Streamlit.

Requires kokoro==0.9.4, soundfile==0.13.1, ffmpeg and the English spaCy model.
Only public model files and fictional scripted reply text are used.
"""
import hashlib
import importlib.metadata
import json
from pathlib import Path
import re
import subprocess
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
REVISION = "f3ff3571791e39611d31c381e3a41a3af07b4987"
MODEL_SHA = "496dba118d1a58f5f3db2efc88dbdc216e0483fc89fe6e47ee1f2c53f18ad1e4"
DIGITS = dict(zip("0123456789", "zero one two three four five six seven eight nine".split()))


def spoken_text(text):
    # Read grid digits individually so 4924 is not heard as a quantity.
    def grid(match):
        return match[1] + " ".join(DIGITS.get(c, c) for c in match[2] if c != " ")
    text = re.sub(r"(training grid |grid |Position )([0-9A-Z ]+)(?=\.)", grid, text)
    return text.replace("UAV", "U A V").strip()


def main():
    import numpy as np
    import soundfile as sf
    import torch
    from kokoro import KModel, KPipeline

    cache = ROOT / ".tts-cache"
    cache.mkdir(exist_ok=True)
    for name in ["config.json", "kokoro-v1_0.pth", "voices/af_heart.pt"]:
        target = cache / name
        target.parent.mkdir(exist_ok=True)
        if not target.exists():
            url = f"https://huggingface.co/hexgrad/Kokoro-82M/resolve/{REVISION}/{name}"
            with urllib.request.urlopen(url, timeout=90) as response, target.open("wb") as out:
                while block := response.read(1024 * 1024):
                    out.write(block)
    model_path = cache / "kokoro-v1_0.pth"
    assert hashlib.sha256(model_path.read_bytes()).hexdigest() == MODEL_SHA
    voice_hash = hashlib.sha256((cache / "voices/af_heart.pt").read_bytes()).hexdigest()
    assert voice_hash.startswith("0ab5709b")
    torch.manual_seed(0)
    torch.set_num_threads(4)
    model = KModel(repo_id="hexgrad/Kokoro-82M", config=str(cache / "config.json"), model=str(model_path)).eval()
    pipeline = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M", model=model)
    voice = torch.load(cache / "voices/af_heart.pt", weights_only=True)
    inventory = json.loads(subprocess.check_output(["node", "scripts/speech_inventory.mjs"], cwd=ROOT))
    destination = ROOT / "static/speech"
    destination.mkdir(parents=True, exist_ok=True)
    clips = []
    for index, text in enumerate(inventory):
        spoken = spoken_text(text)
        identifier = hashlib.sha256(("Kokoro-v1.0-af_heart-speed1.0-v1\n" + text).encode()).hexdigest()[:24]
        wav = cache / (identifier + ".wav")
        target = destination / (identifier + ".mp3")
        if not target.exists():
            pieces = [result.audio.detach().cpu().numpy() for result in pipeline(spoken, voice=voice, speed=1.0)]
            assert pieces, f"Empty audio for {text!r}"
            audio = np.concatenate(pieces)
            assert np.isfinite(audio).all() and len(audio) > 2400 and np.max(np.abs(audio)) > .01
            sf.write(wav, audio, 24000)
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(wav),
                            "-af", "loudnorm=I=-18:TP=-2:LRA=7", "-ar", "24000", "-ac", "1",
                            "-b:a", "96k", "-map_metadata", "-1", str(target)], check=True)
        data = target.read_bytes()
        duration = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries",
                         "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(target)]))
        digest = hashlib.sha256(data).hexdigest()
        clips.append({"text": text, "spokenText": spoken, "url": f"app/static/speech/{target.name}?v={digest[:16]}",
                      "sha256": digest, "bytes": len(data), "durationSeconds": round(duration, 3)})
        print(f"Voice clip {index+1}/{len(inventory)}: {duration:.1f}s", flush=True)
    manifest = {"model": "hexgrad/Kokoro-82M", "version": "1.0", "voice": "af_heart", "language": "en-US",
                "license": "Apache-2.0", "revision": REVISION, "modelSha256": MODEL_SHA,
                "voiceSha256": voice_hash, "generation": "Pre-generated fixed reply bodies; no runtime inference service.",
                "speed": 1.0, "dependencies": {name: importlib.metadata.version(name) for name in
                ["kokoro", "misaki", "torch", "transformers", "soundfile", "spacy", "en-core-web-sm"]}, "clips": clips}
    (destination / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(json.dumps({"clips": len(clips), "bytes": sum(c["bytes"] for c in clips)}))


if __name__ == "__main__":
    main()
