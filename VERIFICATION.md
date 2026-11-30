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

## Pending human/deployment evidence

- Three general-participant pilots and wording/timing review.
- Full actual spoken exchange, cue audibility, speaker/headset echo, false/missed
  wakes, silence timing, interruption and Stop on real audio routes.
- Signed-out public access, cold startup and ten-client deployed load unless
  subsequently recorded.

No Android package, device setting, simulator source, signing file, operational
recording or pre-existing saved library changed for this browser implementation.

## Deployment checkpoint

The source-only repository is https://github.com/AreteKaiAndreia/swarmcontrol-usability
(branch main). It remains private. The existing Streamlit account is signed in,
but its deployment form cannot read this private repository. Automatic approval
review rejected a change to public visibility because a public app does not itself
authorize public source. Explicit owner approval is pending; no public deployment
is claimed and the visibility change was not retried.

Chrome separately loaded Small 0.15 and displayed the working practice/exploration
interface with a correlated scripted battery answer. A completed synthetic report
survived reload. The interface preview is kept locally as a QA artifact, not
participant evidence.
