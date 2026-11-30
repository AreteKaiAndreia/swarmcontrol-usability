# Browser study verification — 2026-11-29

Pilot implementation; these are developer checks, not participant evidence.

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
