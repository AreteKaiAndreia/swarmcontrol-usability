# Browser study verification — 2026-11-29

Pilot implementation; these are developer checks, not participant evidence.

## Version 1.1 — mission-tasking and Kokoro voice

- 39 passing Node tests, including all prior domain/voice lifecycle checks,
  finite mission requests and spoken grid aliases, rejection of unknown grids
  or changed restriction radii, requested-location annotations without movement,
  tasking-specific scoring, and all possible reply segments in the Kokoro bank.
- 74 Kokoro-82M v1.0 / af_heart clips generated locally from fixed fictional
  reply bodies. The bank is 8,491,842 bytes; every clip's exact text, hash and
  generation provenance is recorded. Grid digits are rendered individually.
- Tests exercise actual audio-asset fetching/integrity with a decoded-audio
  double, corruption/missing/cross-origin failure and cancellation before a late
  download. Wake/queue/readout tests inject a playback double; they do not prove
  physical speaker quality or acoustic interruption.
- A real local browser decoded and played the Kokoro sound check through to
  “Kokoro Heart ready · microphone off.” A synthetic walkthrough verified area
  tasking/transmission review, requested-grid inspection, all three saved prompts
  and intended send, labeled grid recovery, the requested LZ radius and nine-row
  results. Voice capture was skipped and marked unavailable. The walkthrough
  comment labels it developer input, not participant evidence.
- The first requested-grid inspector was occluded by an aircraft marker; a
  separate Inspect requests control was added and verified without changing
  aircraft selection targets.
- Real Streamlit AppTest startup passed for version 1.1.
- Published commit 264499e and verified the public setup without sign-in, Kokoro
  sound-check playback through completion, the revised sweep prompt, immutable
  typed transmission, correlated reply and requested-grid annotation.
- Ten simultaneous anonymous hosted startup sessions passed for version 1.1,
  taking 3.85–4.63 seconds each and delivering about 5.99 MB per session. This is
  bounded server startup evidence, not human speech load, sustained capacity or
  perceived voice-quality acceptance.
- Four Python reconstruction/export tests pass. Production dependency audit
  reports zero known vulnerabilities.
- Existing version 1.0 checkpoints are preserved for explicit download; version
  1.1 uses separate progress and scoring. Results must not be pooled across
  changed task/voice conditions.

The earlier version's checks below are historical evidence, not a claim that
all new scenarios have been tested by participants.


## Performed

- 31 passing Node tests cover deterministic facts, identity, message correlation,
  acceptance versus answer, no replay, safe explicit retry, saved prompts, app reset,
  scoring, natural versus injected recovery, timeout/help, missing values, exports
  and ten independent engines.
- Voice-controller tests use recognizer/playback doubles for continuous/paused wake,
  final-only submission, empty timeout/cancel, deduplicated verbatim/chunked readout,
  capture holding, interruption, exact echo suppression and microphone-track shutdown.
- Four Python tests pass for reconstruction, ephemeral corruption repair,
  changed-part rejection and path escape rejection. Independent Python CSV parsing verifies quoted/newline export round trips.
- Real Streamlit AppTest startup passes.
- Ten simultaneous real local WebSocket sessions receive the study component with
  unique server session IDs. Local startup measured about 0.67–0.70 seconds per
  session. This does not establish Community Cloud capacity or client ASR performance.
- Ten simultaneous anonymous hosted WebSocket startup sessions received the study
  component with unique server session IDs at the deployed app on 2026-11-29.
  Startup took 4.65–5.87 seconds per session and delivered about 5.94 MB per session.
  This bounded server/protocol check is not a sustained capacity guarantee, a cold
  start measurement, ten human sessions or a client speech-load test.
- Small 0.15 and 0.22-lgraph loaded through the real browser WebAssembly worker after checksum
  verification. Missing tar directory headers were fixed; versioned URLs prevent
  stale model archives.
- A synthetic browser walkthrough covered briefing/practice, popup confirmation,
  acceptance/reply, fleet/roster/details navigation, all 15 status fields, feedback
  questions, three saved/reopened prompts, intended saved submission, labeled
  recovery, skipped voice exercises, ease ratings, debrief and nine-row results.
  Its comment explicitly identifies developer input, not participant evidence.
- The browser download-event observation stalled in the automation tool and is
  not counted as a verified download. Export format tests remain separate.
- Production npm audit reported zero known advisories after the UUID override.

## Pending human evidence

- Three general-participant pilots and wording/timing review.
- Full actual spoken exchange, cue audibility, speaker/headset echo, false/missed
  wakes, silence timing, interruption and Stop on real audio routes.
- Cold startup and sustained capacity/client speech-load measurements.

No Android package, device setting, simulator source, signing file, operational
recording or pre-existing saved library changed for this browser implementation.

## Deployment checkpoint

The owner explicitly approved making only the source-only repository
https://github.com/AreteKaiAndreia/swarmcontrol-usability public. Its visibility
was changed and verified, and branch main was deployed with Python 3.12 using the
existing Streamlit account. No additional service, secret or account was added.

Public app: https://swarmcontrol-usability.streamlit.app/

An anonymous in-app browser opened the complete setup screen without a sign-in
prompt. The hosted Small 0.15 model loaded through the actual browser worker and
showed “Model ready · microphone off.” The hosted startup check above also passed.

Chrome separately loaded Small 0.15 and displayed the working practice/exploration
interface locally with a correlated scripted battery answer. A completed synthetic report
survived reload. The interface preview is kept locally as a QA artifact, not
participant evidence.
