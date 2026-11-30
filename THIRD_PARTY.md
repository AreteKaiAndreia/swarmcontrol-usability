# Third-party assets

Application source remains the project owner's work. This notice grants no
application-wide open-source license.

- **Vosk Browser 0.0.8**: Apache-2.0; https://github.com/ccoreilly/vosk-browser .
  The package license is in `static/licenses/vosk-browser-LICENSE`. The bundled
  worker contains upstream Vosk/Kaldi/WebAssembly code and notices. UUID is
  overridden to patched 11.1.1; the wrapper uses UUID v4.
- **Vosk Small English 0.15 / English 0.22-lgraph**: Apache-2.0;
  https://alphacephei.com/vosk/models . Original ZIP, derived archive and part
  checksums are in `model_parts/manifest.json`. Weights are unchanged; only archive
  format and directory headers differ. Original model READMEs remain included.
- **Saira, Chakra Petch, JetBrains Mono**: SIL Open Font License 1.1. Unmodified
  fonts and their respective notices are in `static/fonts`.
- **esbuild**: MIT; build-time only, pinned in `package-lock.json`.
- **Streamlit**: Apache-2.0; pinned in `requirements.txt`.

The map, neutral aircraft badges and fixtures are original prototype assets.
No LUCID or unresolved-license tactical symbol images are redistributed.

- **Kokoro-82M v1.0 / af_heart**: Apache-2.0 model weights and inference library;
  https://huggingface.co/hexgrad/Kokoro-82M and https://github.com/hexgrad/kokoro .
  `static/speech` contains generated fictional reply clips, not model weights or
  participant recordings. The public model revision, weight/voice hashes,
  generation settings, dependencies and clip integrity are in its manifest.
  The author gives Heart an A grade in the voice reference; this is not a new
  independent listening evaluation. Apache text is in `static/licenses/Kokoro-LICENSE`.
  Local authoring uses Kokoro/Misaki, PyTorch, Transformers, spaCy's MIT-licensed
  English model, SoundFile and FFmpeg. No authoring runtime, eSpeak binary, model
  weights or environment is shipped to participants. eSpeak-ng's GPL fallback
  is an authoring dependency, not a browser dependency.
