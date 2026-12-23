# WaveHunter — Competition Video Assets (Stored Outside Git)

To keep the Git repository lightweight, the rendered MP4 video files and SRT subtitle track are stored locally outside Git under `/Users/beck/develop/js/wave-hunter-submission-draft/`. All durations and stream parameters below were verified directly with `ffprobe` on 2026-12-23.

## Verified Video & Subtitle Metadata

### 1. Silent Real-Browser Master (For Entrant Voiceover Muxing)

- **Local path**: `/Users/beck/develop/js/wave-hunter-submission-draft/wavehunter-demo-draft-no-narration.mp4`
- **Streams (`ffprobe`)**:
  - Video: `h264` (`yuv420p`), `1280x720`, `30/1 fps`, duration **`106.000000s`**
  - Audio: `aac` (silent placeholder), duration **`106.000000s`**
- **Container duration**: **`106.000000s`** (`1:46`, strictly below the 120-second limit)
- **File size**: `1,909,852` bytes (`1.82 MB`)
- **SHA-256**: `5f6b50ce0a6263e87ed5f01361ccae450f4c600735cd4f06f7b728d3520cde37`

### 2. Synchronized Pacing Preview Cut (Synthetic Voice Reference Only — NOT For Final Submission)

- **Local path**: `/Users/beck/develop/js/wave-hunter-submission-draft/wavehunter-demo-preview-synthetic-voice.mp4`
- **Subtitle sidecar**: `/Users/beck/develop/js/wave-hunter-submission-draft/wavehunter-demo-preview.srt`
- **Streams (`ffprobe`)**:
  - Video: `h264` (`yuv420p`), `1280x720`, `30/1 fps`, duration **`106.000000s`**
  - Audio: `aac` (macOS `say -v Samantha` reference voice), duration **`105.971995s`** (full 7-beat script verified intact with zero truncation and zero silent tail)
  - Subtitles: `mov_text` (`eng`), duration **`106.000000s`**
- **Container duration**: **`106.000000s`** (`1:46`)
- **File size**: `4,389,892` bytes (`4.19 MB`)
- **SHA-256**: `3ea3d121733af27241ae7c180e6513ac75dd09588132ad45f8402ecd5e8fb92c`

## Status & Environment Disclosure

- **Human narration required**: The synthetic-voice preview cut is strictly an internal pacing/timing reference. Per competition rules, the entrant must record their own voiceover following [`../../VIDEO_SCRIPT.md`](../../VIDEO_SCRIPT.md) and mux it onto `wavehunter-demo-draft-no-narration.mp4` before uploading to YouTube.
- **Data scope**: 100% fictional publications (_Lantern Grove Review_, _Briarwood Speculative Quarterly_, _Copper Harbor Poetry_, and Synthetic Demo fixtures). Zero real publisher records, zero third-party trademarks, zero copyrighted music, zero credentials or personal data.
- **Capture environment**: Recorded against the local production Vite build (`http://localhost:4173`) with local multi-origin fictional publisher servers (`:4611`, `:4614`, `:4615`) and the deterministic local test LLM router (`http://localhost:4612/v1`) because Issue #1's public no-key default router is still blocked. No live cloud LLM calls were made during capture.
- **YouTube publication**: **Not yet uploaded.** Requires the entrant's own narration, account, and explicit approval.

## Safe Voiceover Muxing (No `-shortest` Truncation)

First verify your recorded voiceover (`entrant-voiceover.wav`) is `<= 106.0` seconds:

```bash
ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 entrant-voiceover.wav
```

Then mux without `-shortest` so your narration can never be silently cut off, and verify the final MP4 with `ffprobe`:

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

ffprobe -v error -show_entries format=duration:stream=codec_type,duration -of compact \
  /Users/beck/develop/js/wave-hunter-submission-draft/wavehunter-submission-final.mp4
```
