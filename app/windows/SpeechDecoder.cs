using System;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading;

namespace WarmModern
{
    internal sealed class SpeechResult
    {
        public string Text = "";
#if TEST_BUILD
        public long Peak;
#endif
    }

    internal static class SpeechDecoder
    {
        public const string Pack = "whisper-v1.9.2";
        public const string Missing = "Set up the offline Voice pack before using the microphone.";

        public static bool Ready(string folder)
        {
            return File.Exists(Path.Combine(folder, "whisper-cli.exe")) &&
                File.Exists(Path.Combine(folder, "ggml-base.en.bin")) &&
                File.Exists(Path.Combine(folder, "whisper.dll"));
        }

        public static SpeechResult Recognize(string folder, string model, SpeechAudio audio, CancellationToken cancel,
            Action<CancellationToken> capture = null)
        {
            var result = new SpeechResult();
            if (capture == null && !audio.Speech) return result;
            if (model != "base" && model != "tiny" && model != "small") throw new InvalidDataException(Missing);
            if (!Ready(folder) || !File.Exists(Path.Combine(folder, "ggml-" + model + ".en.bin")))
                throw new InvalidDataException(Missing);
            // This pinned CLI suppresses callbacks for "-" unless given a
            // nonempty output stem. No output format flags, no audio files.
            string args = "-of voice-reply -ng -nt -np -nf -t 2 -bs 1 -bo 1 -ac 256 -m ggml-" + model + ".en.bin -f -";
            var info = OfflineTools.Command(folder, "whisper-cli.exe", args);
            cancel.ThrowIfCancellationRequested();
            using (var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancel))
            using (var child = new Process { StartInfo = info })
            {
                timeout.CancelAfter(capture == null ? 15000 : 25000);
                child.Start();
                try
                {
                    using (ChildLifetime.Attach(child))
                    using (timeout.Token.Register(() => OfflineTools.Stop(child)))
                    {
                        var output = child.StandardOutput.ReadToEndAsync();
                        child.BeginErrorReadLine();
                        // The pinned CLI loads the model before it reads stdin.
                        // Overlap that work with this one bounded utterance. No
                        // worker lives between commands or while listening for wake.
                        if (capture != null)
                        {
#if VOICE_PROBE
                            VoiceProbe.Sample(child.Id, 0);
#endif
                            capture(timeout.Token);
                            timeout.Token.ThrowIfCancellationRequested();
                            if (!audio.Speech) return result;
                            timeout.CancelAfter(15000);
                        }
                        using (var input = child.StandardInput.BaseStream) audio.Write(input);
                        while (!child.WaitForExit(25))
                        {
                            timeout.Token.ThrowIfCancellationRequested();
#if TEST_BUILD
                            try { child.Refresh(); result.Peak = Math.Max(result.Peak, child.PeakWorkingSet64); }
                            catch (InvalidOperationException) {}
#if VOICE_PROBE
                            VoiceProbe.Sample(child.Id, result.Peak);
#endif
#endif
                        }
                        timeout.Token.ThrowIfCancellationRequested();
                        if (child.ExitCode != 0) throw new InvalidDataException("Check the offline Voice pack and Windows C++ runtime.");
                        string reply = output.GetAwaiter().GetResult().Trim();
                        if (reply.Length <= 180) result.Text = reply;
                        return result;
                    }
                }
                finally { OfflineTools.Stop(child); }
            }
        }
    }
}
