# WaveHunter — Draft Competition Video Asset (Outside Git)

To avoid bloating the Git repository with binary video files, the assembled silent draft browser capture is stored locally outside Git.

## Draft Video Metadata

- **Local path**: `/Users/beck/develop/js/wave-hunter-submission-draft/wavehunter-demo-draft-no-narration.mp4`
- **Format**: H.264 (`yuv420p`), 1280×720 (16:9), AAC silent audio placeholder (`+faststart`)
- **File size**: `1,508,813` bytes (`1.44 MB`)
- **Duration**: `77.52` seconds (strictly below the 120-second competition limit)
- **SHA-256**: `6f320123a783fc034bbb71fd9cacba64f2b00dd4f35e5e986aafb632954542cb`
- **Data scope**: 100% fictional publications (_Lantern Grove Review_, _Briarwood Speculative Quarterly_, _Copper Harbor Poetry_, and Synthetic Demo fixtures). Zero real publisher records from `src/data/realCatalog.ts`, zero third-party trademarks, zero copyrighted music, zero credentials or personal data.

## Important Status Notice

- **Narration placeholder**: This draft contains **silent audio only**. Per competition integrity rules, no synthetic voice was generated to impersonate the entrant. The entrant must record their own spoken explanation following [`../../VIDEO_SCRIPT.md`](../../VIDEO_SCRIPT.md) and [`../../VIDEO_STORYBOARD.md`](../../VIDEO_STORYBOARD.md).
- **Capture environment**: Recorded against the production Vite build (`vite preview`) with local multi-origin fictional publisher nodes and the local test router because Issue #1's funded public no-key default router is not yet provisioned. Once the public no-key router is live, you may optionally re-record directly against `https://wavehunter-preview.pages.dev`.
- **YouTube publication**: Not yet uploaded. Requires the entrant's own YouTube account and explicit approval.

## Muxing Entrant Voiceover

```bash
ffmpeg -y \
  -i /Users/beck/develop/js/wave-hunter-submission-draft/wavehunter-demo-draft-no-narration.mp4 \
  -i entrant-voiceover.wav \
  -map 0:v:0 -map 1:a:0 \
  -c:v copy -c:a aac -b:a 192k -shortest \
  -movflags +faststart \
  /Users/beck/develop/js/wave-hunter-submission-draft/wavehunter-submission-final.mp4

ffprobe -v error -show_entries format=duration \
  -of default=noprint_wrappers=1:nokey=1 \
  /Users/beck/develop/js/wave-hunter-submission-draft/wavehunter-submission-final.mp4
```
