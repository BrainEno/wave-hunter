# WaveHunter — Competition Demo Narration Script

- **Target duration**: 95–105 seconds (strictly under the official 120-second limit)
- **Word count**: ~235 words (~140–150 words per minute natural speaking pace)
- **Speaker**: **Entrant (human voiceover required)** — do not substitute synthetic TTS or claim synthetic speech is the entrant's explanation.
- **Data policy**: Fictional publishers only (*Lantern Grove Review*, *Briarwood Speculative Quarterly*, *Copper Harbor Poetry*, and synthetic demo fixtures). Zero real publisher records, zero third-party trademarks, zero copyrighted music, zero personal data or API keys.

## Timed Narration Script

### Beat 1 — Introduction & Purpose (0:00–0:13 | ~33 words)
> Hi, I'm the creator of WaveHunter. Independent writers waste hours decoding scattered literary submission rules, while avoiding AI tools that upload or critique unpublished manuscripts. WaveHunter is an evidence-based submission-rules checker—never a literary critic.

### Beat 2 — Open Agentic Web Network & Internal Delegation (0:13–0:29 | ~40 words)
> Built on Open Agentic Web MVP Profile 0.2 and the official `nsDeploy` browser runtime, WaveHunter runs a two-agent network right in your browser. Here, `wave_hunter_assistant` delegates guideline extraction to an internal `publisher_evidence_normalizer` agent, verifying lossless provenance before any rule check runs.

### Beat 3 — Fictional Publisher Node & Machine-Readable Artifacts (0:29–0:43 | ~31 words)
> Instead of brittle scraping, publishers can host static, CORS-enabled Open Agentic Web nodes. Using our fictional preview fixtures, WaveHunter compiles and validates `agent-manifest.json`, resolved network JSON, and structured `guidelines.json` with SHA-256 checksums.

### Beat 4 — Explicit Consent Before Cross-Origin Access (0:43–0:57 | ~34 words)
> When a writer checks a remote fictional publisher—here, Briarwood Speculative Quarterly on a separate origin—WaveHunter stops before sending any network request. An explicit consent dialog names the exact destination origin and purpose before the user approves.

### Beat 5 — Grounded Eligibility Result with Evidence (0:57–1:13 | ~38 words)
> After approval, the peer network runs locally in the caller's tab while inheriting the caller's router and never receiving BYOK keys. Eligibility is evaluated deterministically—pass, fail, or unknown—backed by source URLs, verbatim excerpts, verification timestamps, and an honest peer-attested provenance stamp.

### Beat 6 — Conformance, Provenance & Conservative Safeguards (1:13–1:27 | ~35 words)
> WaveHunter also includes an in-browser Profile 0.2 conformance and privacy self-audit. It verifies real-versus-synthetic provenance isolation, recursive manuscript privacy invariants, and conservative handling of unknown policies and fees—never auto-submitting or guessing unconfirmed rules.

### Beat 7 — Local Manuscript Privacy Close (1:27–1:40 | ~29 words)
> Finally, your manuscript stays strictly in your browser. Word count is computed locally, and manuscript text is never sent to peer origins, prompts, logs, or remote storage. Check the rules. Keep the work yours.

---

## Recording & Assembly Guide for the Entrant

1. **Review the silent browser footage**: Open the draft browser capture documented in `submission/assets/video/README.md` and play it while practicing the 7 timed beats above.
2. **Record your own voiceover**: Record a clean mono or stereo WAV/M4A track (e.g., `entrant-voiceover.wav`) using your microphone in a quiet room, aiming for 95–105 seconds total. No background music is needed (avoids any copyright risk).
3. **Mux voiceover with the browser footage**:
   ```bash
   ffmpeg -y \
     -i /Users/beck/develop/js/wave-hunter-submission-draft/wavehunter-demo-draft-no-narration.mp4 \
     -i entrant-voiceover.wav \
     -map 0:v:0 -map 1:a:0 \
     -c:v copy -c:a aac -b:a 192k -shortest \
     -movflags +faststart \
     wavehunter-submission-final.mp4
   ```
4. **Verify final duration is strictly under 120 seconds**:
   ```bash
   ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 wavehunter-submission-final.mp4
   ```
5. **Upload to YouTube (Entrant-only step)**: Upload `wavehunter-submission-final.mp4` to your YouTube account as **Public** (or **Unlisted** if permitted by the Devpost form—check Official Rules §4 requiring a public YouTube link), add English captions matching the script above, and paste the verified YouTube URL into the official submission form.
