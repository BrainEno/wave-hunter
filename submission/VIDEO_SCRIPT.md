# WaveHunter — Competition Demo Narration Script

- **Verified duration**: **106.00 seconds (1:46)** — strictly below the official 120-second limit and synchronized 1:1 with the 106.00-second silent browser master (`wavehunter-demo-draft-no-narration.mp4`) and SRT subtitle file (`wavehunter-demo-preview.srt`).
- **Word count**: ~237 words (~135–145 words per minute natural speaking pace across 7 beats with brief pauses).
- **Speaker**: **Entrant (human voiceover required for final submission)** — a macOS `say` (`Samantha`) synthetic-voice preview cut (`wavehunter-demo-preview-synthetic-voice.mp4`) exists locally strictly as a pacing/timing reference and must **not** be submitted as the entrant's own narration.
- **Data policy**: Fictional publishers only (*Lantern Grove Review*, *Briarwood Speculative Quarterly*, *Copper Harbor Poetry*, and Synthetic Demo fixtures). Zero real publisher records from `src/data/realCatalog.ts`, zero third-party trademarks, zero copyrighted music, zero personal data or API keys.

## Timed Narration Script (Synchronized to Exact 106.00s Master)

### Beat 1 — Introduction & Purpose (`0:00–0:14` | `00:00:00.000 --> 00:00:13.760`)
> Hi, I'm introducing WaveHunter. Independent writers waste hours decoding scattered literary submission rules, while avoiding AI tools that upload or critique unpublished manuscripts. WaveHunter is an evidence-based submission-rules checker—never a literary critic.

### Beat 2 — Open Agentic Web Network & Internal Delegation (`0:14–0:31` | `00:00:13.890 --> 00:00:30.745`)
> Built on Open Agentic Web MVP Profile 0.2 and the official `nsDeploy` browser runtime, WaveHunter runs a two-agent network right in your browser. Here, `wave_hunter_assistant` delegates guideline extraction to an internal `publisher_evidence_normalizer` agent, verifying lossless provenance before any rule check runs.

### Beat 3 — Fictional Publisher Node & Machine-Readable Artifacts (`0:31–0:47` | `00:00:30.875 --> 00:00:47.042`)
> Instead of brittle scraping, publishers can host static, CORS-enabled Open Agentic Web nodes. Using our fictional preview fixtures, WaveHunter compiles and validates `agent-manifest.json`, resolved network JSON, and structured `guidelines.json` with SHA-256 checksums.

### Beat 4 — Explicit Consent Before Cross-Origin Access (`0:47–1:01` | `00:00:47.171 --> 00:01:00.577`)
> When a writer checks a remote fictional publisher—here, Briarwood Speculative Quarterly on a separate origin—WaveHunter stops before sending any network request. An explicit consent dialog names the exact destination origin and purpose before the user approves.

### Beat 5 — Grounded Eligibility Result with Evidence (`1:01–1:18` | `00:01:00.707 --> 00:01:17.927`)
> After approval, the peer network runs locally in the caller's tab while inheriting the caller's router and never receiving BYOK keys. Eligibility is evaluated deterministically—pass, fail, or unknown—backed by source URLs, verbatim excerpts, verification timestamps, and an honest peer-attested provenance stamp.

### Beat 6 — Conformance, Provenance & Conservative Safeguards (`1:18–1:34` | `00:01:18.056 --> 00:01:33.797`)
> WaveHunter also includes an in-browser Profile 0.2 conformance and privacy self-audit. It verifies real-versus-synthetic provenance isolation, recursive manuscript privacy invariants, and conservative handling of unknown policies and fees—never auto-submitting or guessing unconfirmed rules.

### Beat 7 — Local Manuscript Privacy Close (`1:34–1:46` | `00:01:33.926 --> 00:01:46.000`)
> Finally, your manuscript stays strictly in your browser. Word count is computed locally, and manuscript text is never sent to peer origins, prompts, logs, or remote storage. Check the rules. Keep the work yours.

## Recording & Assembly Guide for the Entrant

1. **Preview pacing**: Play `/Users/beck/develop/js/wave-hunter-submission-draft/wavehunter-demo-preview-synthetic-voice.mp4` locally to verify visual flow and beat timing (`106.00s`).
2. **Record your own voiceover**: Record a clean WAV/M4A track (`entrant-voiceover.wav`) targeting **100–106 seconds** (matching the 7 beats above). Do not add copyrighted background music.
3. **Verify voiceover duration BEFORE muxing** (so no speech is ever truncated):
   ```bash
   ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 entrant-voiceover.wav
   ```
   Confirm the voiceover duration is `<= 106.0` seconds (or adjust speech pace to fit the 106.00s video master).
4. **Mux your human voiceover with the 106.00s silent browser master** (without `-shortest`, so audio is never silently cut off):
   ```bash
   ffmpeg -y \
     -i /Users/beck/develop/js/wave-hunter-submission-draft/wavehunter-demo-draft-no-narration.mp4 \
     -i entrant-voiceover.wav \
     -i /Users/beck/develop/js/wave-hunter-submission-draft/wavehunter-demo-preview.srt \
     -map 0:v:0 -map 1:a:0 -map 2:s:0 \
     -c:v copy -c:a aac -b:a 192k \
     -c:s mov_text -metadata:s:s:0 language=eng \
     -movflags +faststart \
     /Users/beck/develop/js/wave-hunter-submission-draft/wavehunter-submission-final.mp4
   ```
5. **Verify final MP4 stream durations (< 120s and zero truncation)**:
   ```bash
   ffprobe -v error -show_entries format=duration:stream=codec_type,duration -of compact \
     /Users/beck/develop/js/wave-hunter-submission-draft/wavehunter-submission-final.mp4
   ```
6. **Upload to YouTube (Entrant-only step)**: Upload `wavehunter-submission-final.mp4` as a **Public** YouTube video under your account, attach `wavehunter-demo-preview.srt` as English captions, and enter the public URL in the Devpost form.
