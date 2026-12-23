# WaveHunter — Competition Submission Package (Issue #5)

- **Repository**: `BrainEno/wave-hunter`
- **Baseline**: `main` commit `e1f786393cea2cba56efffb3b80a5feb4361b8aa` (including merged PR #28)
- **Normative specification**: Open Agentic Web MVP Profile 0.2 (2026-11-06, commit `fd872b9221aeb8ff762b75a5badbf84b23c133cc`)
- **Submission deadline**: 2027-01-11 08:00 Pacific (**2027-01-12 00:00 Taiwan**)
- **Judging ends**: 2027-01-18 17:00 Pacific (**2027-01-19 09:00 Taiwan**)

## Package Contents

| Artifact                                                     | Purpose                                                                                                                                     | Status                                                   |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| [`DESCRIPTION.md`](DESCRIPTION.md)                           | Full English competition description for official submission form                                                                           | Ready                                                    |
| [`DESCRIPTION_SHORT.md`](DESCRIPTION_SHORT.md)               | Concise English summary for short-field submission inputs                                                                                   | Ready                                                    |
| [`VIDEO_SCRIPT.md`](VIDEO_SCRIPT.md)                         | Exact `106.00s` timed English narration script (< 120s) + safe `ffmpeg` muxing guide                                                        | Ready (awaits entrant human voiceover)                   |
| [`VIDEO_STORYBOARD.md`](VIDEO_STORYBOARD.md)                 | Shot-by-shot browser actions aligned 1:1 to exact `106.00s` SRT timecodes                                                                   | Ready                                                    |
| [`SCREENSHOTS.md`](SCREENSHOTS.md)                           | Index & evidence mapping for 7 fictional-only desktop screenshots with explicit origin & LLM route disclosure                               | Ready                                                    |
| [`assets/screenshots/`](assets/screenshots/)                 | 7 real Chromium screenshots (local multi-origin production build; 0 real publisher leaks verified)                                          | Ready                                                    |
| [`assets/video/README.md`](assets/video/README.md)           | Verified `106.00s` silent master (`1.82 MB`) & `106.00s` synthetic-voice pacing preview (`4.19 MB`) metadata + SHA-256 (stored outside Git) | Draft ready (entrant voiceover & YouTube upload pending) |
| [`FINAL_CONFORMANCE_REVIEW.md`](FINAL_CONFORMANCE_REVIEW.md) | Fresh Profile 0.2 + ADR-0006/ADR-0007 audit, public HTTPS evidence, Campaign Planner/Scheduler limitation & Issue #1 blocker                | Complete (external blockers documented)                  |

## Remaining Human-Only Steps (Not Yet Complete)

This package is **not** a completed competition submission until the entrant/maintainer finishes these four external/human-only items:

1. **Resolve Issue #1 (Funded No-Key Default Router)**: Provision a server-side inference proxy with provider credentials held server-side, rate limits, and a hard spending cap through 2027-01-18 17:00 PT, then update `public/agent-manifest.json` and verify unauthenticated browser execution on `https://wavehunter-preview.pages.dev`.
2. **Record Entrant Voiceover**: Record your own spoken narration (~100–106s) using `VIDEO_SCRIPT.md` and mux it onto the `106.00s` silent master (`assets/video/README.md`) without `-shortest` truncation.
3. **Upload to YouTube**: Publish the final human-narrated video (< 120s) to YouTube under your account and record the public link.
4. **Submit Official Form**: Enter the description, screenshots, public HTTPS demo URL, and YouTube link on Devpost before **2027-01-11 08:00 Pacific (2027-01-12 00:00 Taiwan)**.
