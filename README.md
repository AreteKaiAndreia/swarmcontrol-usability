# SwarmControl usability study

A public, self-guided Streamlit experiment with working SwarmControl operator
workflows. Seven exercises cover nine usability specifications. The fictional
map, aircraft observations and chat replies are deterministic. Microphone input
uses real local Vosk recognition. No aircraft or external controller can be operated.

**No database, participant account, paid API, cloud recognition or extra hosting
service is required.** Results remain in the participant's browser and are shown
at the end for manual recording. CSV, JSON, clipboard and print controls are included.
No raw microphone audio is saved.

**Public study:** https://swarmcontrol-usability.streamlit.app/
Participants can open it without signing in. Use desktop Chrome for the study.

## Run locally

Use Python 3.12:

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/streamlit run streamlit_app.py
```

Open the printed local URL. The committed frontend bundle and model parts are
sufficient; Node is needed only when editing the frontend:

```sh
npm ci
npm run build
npm test
.venv/bin/python -m unittest discover -s tests -p 'test_*.py' -v
```

`model_parts/manifest.json` pins both existing Apache-2.0 Vosk models. Startup
reconstructs and verifies their archives under `static/models/`. These ephemeral
files contain public model data, never participant data. Parts fit GitHub's upload
limits without Git LFS. Exclude environments, dependencies, test artifacts,
Android sources, research data and local credentials from the deployment.

## Deploy with the existing GitHub + Streamlit accounts

1. Put **this directory's contents** at the study GitHub repository root.
   Include the built `frontend/study.bundle.js`, `model_parts`, fonts, protocol,
   helpers and `.streamlit/config.toml`.
2. In Streamlit Community Cloud choose that repository, branch `main` and
   entrypoint `streamlit_app.py`. Select Python 3.12. No secrets are needed.
3. Make the app publicly viewable. This deployment uses the source-only public
   repository `AreteKaiAndreia/swarmcontrol-usability`, expressly approved by the
   owner; the existing Streamlit account could not deploy it while private.
4. Open the URL while signed out. It must show setup without a login prompt.
5. Pilot the full protocol with three general participants before freezing the
   recruitment version. Software checks do not replace human audio checks.

The first-round goal is 100 participants over time and 10 simultaneous sessions.
Ten simultaneous anonymous hosted startup sessions passed on 2026-11-29, taking
about 3.85–4.63 seconds each. This bounded server check does not establish sustained
free-host capacity, cold-start time or simultaneous client speech performance.

## Experiment

Setup begins with a prominent full-width “We’re testing the software. Not you.”
message before the participant form. The briefing repeats that capabilities are
not being assessed and there are no pass/fail grades. Confusion and difficulty
are evidence for improving the software.

General participants use desktop/laptop Chrome, headphones, microphone and a quiet
room. Setup and model downloads are outside the timer. Allow briefing 3 minutes,
unscored practice 3, exercises 19 and debrief 5.

Complete wording and exact prompts are versioned in `protocol.json` and displayed
beside the app. Do not coach button choices. Help records assistance; Give up and
timeout retain unsuccessful attempts.

| Exercise | Budget | Exact messages / required activity |
|---|---:|---|
| Practice | 3 min | Find UAV 99; `Hold position IVO grid 4917 5173.`; optionally try the same request after “SwarmControl.” |
| 1 — Controls | 90 s | Before tasking, inspect UAV 51 and return to Task. |
| 2 — Commander update | 180 s | Before a sweep, report grid, battery, arming and independent freshness for UAV 51, 52 and 53. |
| 3 — Area tasking | 120 s | `Conduct an area sweep IVO grid 4924 5193.` Inspect the requested location, reply, delivery and Review; explain what is confirmed. |
| 4 — Preplanned missions | 240 s | Save/reopen Sweep North → `Conduct an area sweep IVO grid 4924 5193.`; Hold West → `Hold position IVO grid 4908 5180.`; Return to user → `Return to my location.` Send only Sweep North. |
| 5 — Retask + recall | 180 s | `SwarmControl, conduct an area sweep IVO grid 4932 5201.` Recall requested grid, subswarm and execution uncertainty without viewing the app. |
| 6 — Grid recovery | 120 s | Recover a natural error, or correct the labeled 4924 5183 example with `Conduct an area sweep IVO grid 4924 5193.` |
| 7 — Helicopter restriction | 210 s | `SwarmControl, conduct an area sweep IVO grid 4924 5193.` Interrupt with `SwarmControl, establish a temporary restricted flying area within 500 feet of LZ Dodo.` Finish with `SwarmControl, stop listening.` |


Each exercise ends with the same 1–7 ease rating. The debrief asks about confusion,
trust/uncertainty, voice preferences and the most important improvement.

### Specification mapping

These are the original **planning estimates for five operators**, not observed
baselines for general participants. Group goals are provisional. Version 1.1 changes task context and spoken recall facts; do not pool its results with the status-only version 1.0.

| Aspect | Original estimated current | Proposed goal |
|---|---|---|
| Controls | 3/5; median 90 s | ≥80% independent within 45 s |
| Awareness | 3/5 accurate within 120 s | 100% accurate within 90 s, including stale/unavailable fields |
| Feedback | 3/5 correct | 100% correct; zero false completion claims |
| Saved prompts | 3/5 within 240 s | ≥80% independent within 150 s; zero accidental sends |
| Hands-free | 3/5 first attempt; about 4 s delay | ≥80% correct first attempt; median submission delay ≤3 s |
| Spoken recall | About 2/3 facts | 100% recall all three facts, including uncertainty |
| Error recovery | 2/5 independent within 75 s | Natural detection separate; ≥80% independent recovery within 30 s |
| Interrupt/Stop | 3/5 interruption; 2/5 shutdown | ≥80% interruption; 100% verified Stop and correct microphone understanding |
| Ease | Median 4/7 | Median ≥6/7 |

A labeled recovery example does **not** establish unprompted detection. Natural
recognition errors identified by participants are recorded separately. A self-guided
study cannot independently observe outside help, screen viewing or headphone use.
These observations do not establish Android field, endurance or ASR accuracy results.

## Interface and behavior

- Prepare / Task / Monitor / Review mirror the current Android information structure.
- Task includes popup composition, immutable review, expanded conversation and the
  saved prompt library. Saving never sends; confirmation sends exact text.
- Tasking replies mark requested grids and the requested 500-foot LZ boundary on the schematic map. Markers are not execution, coverage or activation evidence. Aircraft never move.
- Map selection, pan, zoom, focus, layers and inspection use the same frozen
  aircraft facts as Monitor and replies.
- Monitor retains fleet/group navigation, collapsed rosters and read-only details.
  Unknown altitude, endurance, voltage and health checks remain unavailable.
- Review reports lifecycle data unavailable; chat never creates completed tasks.
- Start new app session clears conversation/draft/selection but retains library,
  connection, map and the separate experiment observations.
- Connection controls change only the scripted study connection. Reconnection
  never replays. Native USB/TLS, Android services/lock-screen behavior and unrelated
  ATAK tools are outside this browser version.

The finite grammar supports the exact fictional tasking requests in `frontend/tasking.js`, plus fleet/aircraft status, battery, position/location and arming queries. IVO / in the vicinity of, digit-by-digit grids, LZ / landing zone and five hundred / 500 normalize to the same fixtures. Unknown grids or changed radii are not silently accepted. Spoken numbers and punctuation are normalized for matching without
changing stored submissions. Unsupported wording gets a fixed reply. Acceptance is
due after 300 ms and replies after 1.5 seconds; actual delivery timing is logged.

## Speech

`vosk-browser@0.0.8` runs in a Web Worker with checksum-verified Small English 0.15
or English 0.22-lgraph. Scored voice exercises use Small 0.15. Changes stop
listening; affected scored exercises are flagged. Headphone/browser/technical
deviations stay visible.

Speak-only mode recognizes `SwarmControl` / `swarm control`, plays a tone, strips
the wake phrase and submits one final utterance after approximately 1.5 seconds
of silence. Wake-only capture expires after ten seconds. Capture is bounded to
120 seconds and 16,384 characters. Partials never send. Exact local phrases
`SwarmControl cancel message` and `SwarmControl stop listening` cancel/stop.

New reply bodies are read once in arrival order with **Kokoro-82M v1.0,
Heart (`af_heart`), American English**, replacing browser/system TTS. The model
weights are Apache-2.0. The model author's voice reference grades Heart A:
https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md . Voice preferences
remain subjective; this grade is not our own participant evaluation.

Because every reply is predetermined, `scripts/generate_speech.py` generates the
74 reply segments locally in advance. About 8.5 MB of MP3 audio is served by the
same Streamlit app. Participants need no TTS download, GPU, system voice, API or
extra account. No participant text is sent for synthesis. `static/speech/manifest.json`
records the pinned public model revision, hashes, exact source text and spoken
rendering. Grid digits are pronounced individually; no introduction is added.
Browser playback verifies clip hashes before decoding and never falls back to a
system or cloud voice. Missing/corrupt clips cause a visible technical issue.

Playback waits during capture. Wake interruption cancels active audio and pending
fetches; obsolete audio cannot start afterward. Chat retains the whole reply.
Echo cancellation is requested; exact playback echo is suppressed. Physical
speaker/headset reliability and perceived quality require human pilot evidence.

Popup dictation and Hey Swarm listening fill drafts only. A short microphone tap
starts dictation; a 500 ms hold provides push-to-talk. Stop closes microphone
tracks. A hidden/closed tab stops capture and requires explicit re-enable.

## Local results and recovery

The checkpoint contains anonymous session ID, profile, task events, submitted
text/transcripts, answers, ratings, comments and app state. Browser storage is
disclosed before explicit agreement. No participant-content callback goes to Python.

Version 1.1 uses a separate browser checkpoint so old exercises are not resumed under new scoring; a previous version’s checkpoint can be downloaded from setup and is not erased.

Reload presents Resume instead of restarting audio. Affected timing is flagged;
pending messages become uncertain and never replay. Corrupt checkpoints are
preserved for explicit download/clear. Storage failures show a warning. Lost
incognito/browser storage and another device cannot be recovered centrally.

The end screen includes nine specification rows, outcomes/times/waits/ratings,
detailed checks and comments. Failed, assisted and partial attempts remain visible.
Missing/technical timing is unassessed, never zero latency. JSON retains event
evidence; CSV includes summary rows plus exercise/profile/comment data. CSV cells
are escaped against formulas.

Use the downloadable blank recording sheet for manual aggregation: one row per
session ID, separate success/failure/help/technical counts, explicit denominators
and median timings. Do not infer unique people from browser report counts.

## Verification

See `VERIFICATION.md` for performed developer checks and pending human checks.
No participant study, institutional determination, custom-model approval, Android
phase completion or handset acceptance is implied.
