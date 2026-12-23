# Offline voice samples

The twelve PCM WAV fixtures are purpose-made for [issue 1](https://github.com/malacon/family-calendar/issues/1). They contain silence or Windows SAPI synthesized English, never speech captured from the household. The generator [make-clips.ps1](make-clips.ps1) lists each utterance and the local Microsoft David Desktop or Zira Desktop voice. It writes 16 kHz, 16-bit mono WAV files without opening the microphone or playing them. Run it only when intentionally updating the fixtures. Installed voice versions may produce different bytes.

## Reproduce on Windows x64

Use the project’s locked dependencies and Windows WebView2. From `app/` run the following in PowerShell. The setup command downloads pinned test tools into the ignored `.cache/offline-tools` folder. Use `-Pack Voice` instead of `Benchmark` when only running the speech app suite.

```powershell
.\scripts\setup-offline.ps1 -Pack Benchmark -TestTools
pnpm benchmark:voice
pnpm test:voice
```

The benchmark runs eleven clips twice per model through the Windows audio gate and real Whisper CLI. The wake clip is a separate test of the local Windows speech recognizer. [actions.ts](actions.ts) compares intended actions and answers, ignoring punctuation and casing. Silence and unrelated speech count as control trials. A failed base.en expectation or missing pack fails the command. The machine-readable output is `.cache/voice-measure/measurements.json`. No raw user speech is needed.

## Fujitsu result

On the dual-core Intel i5-7200U with 8 GB RAM, one isolated run produced the following measurements. First means the first voiced clip for a model. Warm times cover the ten voiced clips in its second pass. Figures include the 600 ms endpoint allowance and a fresh CLI process per voiced clip. Windows file caching can affect both passes. This is time to a decoded action, excluding UI, scheduling, microphone drivers and speech playback. It is not a cold-boot or distance test.

| Model    | Correct outcomes | False actions on controls | First  | Warm median | Warm maximum | Peak child working set |
| -------- | ---------------- | ------------------------- | ------ | ----------- | ------------ | ---------------------- |
| tiny.en  | 16/22            | 0/4                       | 5.53 s | 1.16 s      | 2.47 s       | 135 MiB                |
| base.en  | 22/22            | 0/4                       | 1.75 s | 1.43 s      | 2.03 s       | 216 MiB                |
| small.en | 20/22            | 0/4                       | 3.84 s | 3.13 s      | 4.22 s       | 594 MiB                |

Tiny missed the dinner question and both grocery wordings. Small missed the chore completion. Base matched all intended outcomes in this small set. Its slowest second-pass trial exceeded the two-second target. The result supports base.en as the current pack and says little about other voices or room noise.

The separate native probe sampled the app process for about six seconds in each idle mode. An isolated run measured 0.13%, 0% and 0% CPU for off, tap-ready and waiting for the wake phrase, with 57, 57 and 72 MiB host working sets. Short samples round to zero. Wake used a paced silent stream. Peak Whisper child memory was 216 MiB. A touch navigation interrupted a command in 93 ms. No TCP or UDP endpoints appeared in 31 host and worker samples. Sampling can miss short connections and excludes independent WebView processes. It is not packet capture or a measurement of the entire Windows installation.

## Time to a visible answer

The app starts loading base.en when a command begins. Loading overlaps recording and the decoder gets the bounded clip after the speech gate closes. No Whisper worker waits in the background. The [paced test](../offline/voice.spec.ts) feeds the same recordings in real time with WebView networking off. It measures from tapping Speak to the frame after the visible answer is laid out. It subtracts the recorded time through the last voiced frame and keeps the 600 ms end-of-speech pause. A separate interruption test stops the worker while the sample is playing and checks for a late reply.

On December 23, 2026 the Fujitsu displayed all 27 expected replies in three runs. Each run used three passes with the same dinner, chores and grocery recordings. Overall, 25 of 27 replies appeared within two seconds. The median over all three runs was 1.37 seconds. Touch controls stayed available.

| Run                                    | First reply | Median | Range       | Within two seconds |
| -------------------------------------- | ----------- | ------ | ----------- | ------------------ |
| Other checks in progress               | 1.44 s      | 1.44 s | 1.20–2.17 s | 8/9                |
| Full local suite                       | 1.32 s      | 1.26 s | 1.19–1.43 s | 9/9                |
| Release build alongside Windows checks | 1.32 s      | 1.62 s | 1.17–2.20 s | 8/9                |

In the last run navigation canceled a command in 112 ms. The native process stayed at 57–72 MiB during the idle probes and the Whisper worker peaked at 216 MiB. None of the 26 endpoint samples showed an open socket. Background load and scheduling can affect latency. Treat two seconds as a target. The clips are synthetic, the speaker output goes to memory and this method cannot measure microphone latency.

## What still needs people

Run Demo with physical networking disconnected, then use a network monitor on the consenting test machine with networking available. Check the real microphone, release after disabling voice, speaker playback and interruption, and repeat near the panel and across a busy kitchen. Test false wake-ups over longer stretches. Record timings and counts only. Do not retain recordings, transcripts or household calendars.
