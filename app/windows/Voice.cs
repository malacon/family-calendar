using System;
using System.IO;
using System.Linq;
using System.Speech.Recognition;
using System.Speech.Synthesis;
using System.Threading;
using System.Threading.Tasks;

namespace WarmModern
{
    // All audio and the installed recognition grammar live in this process.
    // User actions are serialized so spoken replies cannot trigger a command.
    internal sealed class Voice
    {
        readonly string root;
        readonly object gate = new object();
        readonly object engine = new object();
        string job;
        CancellationTokenSource active;
        string Folder { get { return OfflineTools.Folder(root, SpeechDecoder.Pack); } }
        public Voice(string root) { this.root = root; }

#if TEST_BUILD
        public bool Busy { get { lock (gate) return active != null; } }
        string mock, input;
        bool simulated;
        readonly AutoResetEvent wake = new AutoResetEvent(false);

        public int Test(string kind, string content)
        {
            lock (gate)
            {
                if (kind == "wake") { wake.Set(); return 0; }
                if (kind == "simulate" || kind == "wait" || kind == "denied") simulated = true;
                if (kind == "sample" || kind == "paced") simulated = false;
                mock = kind;
                input = content;
                if (kind == "paced")
                    using (var sample = SpeechAudio.Sample(File.ReadAllBytes(ClipPath(content))))
                        return sample.DurationMilliseconds - sample.TailMilliseconds;
                return 0;
            }
        }

        static string ClipPath(string clip)
        {
            if (!new[] { "tomorrow", "week", "dinner", "chores", "add", "put", "finish", "yes", "cancel", "other", "quiet", "wake" }.Contains(clip))
                throw new InvalidDataException("Unknown speech sample.");
            return Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", "tests", "voice", clip + ".wav"));
        }
#endif

        public bool Ready()
        {
#if TEST_BUILD
            if (simulated) return true;
#endif
            return SpeechDecoder.Ready(Folder);
        }

        public void Stop(string key = null)
        {
            lock (gate)
            {
                if (active != null && (key == null || key == job)) active.Cancel();
            }
        }

        public Task<string> Run(string action, string key, string text, Action decoding)
        {
            Guid id;
            if (!Guid.TryParse(key, out id) || !Ready()) throw new InvalidDataException(SpeechDecoder.Missing);
            CancellationTokenSource source;
            lock (gate)
            {
                Stop();
                job = key;
                active = source = new CancellationTokenSource();
            }
            var cancel = source.Token;
            return Task.Run(() => {
                try
                {
                    lock (engine)
                    {
                        cancel.ThrowIfCancellationRequested();
                        if (action == "speakVoice")
                        {
                            source.CancelAfter(45000);
                            Say(text, cancel);
                            return "";
                        }
                        if (action == "wakeVoice")
                        {
                            WaitForWake(cancel);
                            return "";
                        }
                        source.CancelAfter(27000);
                        return Listen(cancel, decoding);
                    }
                }
                catch (InvalidDataException) { throw; }
                catch (Exception)
                {
                    throw new InvalidDataException(cancel.IsCancellationRequested ? "Voice stopped." :
                        action == "speakVoice" ? "Spoken replies need an installed English voice." :
                        action == "wakeVoice" ? "Wake listening needs an installed English recognizer and microphone access." :
                        "Voice is unavailable. Check your microphone and offline Voice pack.");
                }
                finally
                {
                    lock (gate) { if (active == source) { active = null; job = null; } }
                    source.Dispose();
                }
            });
        }

        string Listen(CancellationToken cancel, Action decoding)
        {
            SpeechAudio audio;
#if TEST_BUILD
            string kind, words;
            lock (gate) { kind = mock; words = input; mock = input = null; }
            if (kind == "denied") throw new InvalidDataException("Check Windows microphone access for desktop apps.");
            if (kind == "wait") { cancel.WaitHandle.WaitOne(); cancel.ThrowIfCancellationRequested(); }
            if (kind == "simulate") return words;
            if (kind != "sample" && kind != "paced") throw new InvalidDataException("Select a prerecorded command.");
            audio = SpeechAudio.Sample(File.ReadAllBytes(ClipPath(words)));
#else
            audio = new SpeechAudio();
#endif
            using (audio)
            {
                return SpeechDecoder.Recognize(Folder, "base", audio, cancel, inputCancel => {
#if TEST_BUILD
                    if (kind == "paced") inputCancel.WaitHandle.WaitOne(audio.DurationMilliseconds);
#else
                    Microphone.Capture(audio, inputCancel);
#endif
                    inputCancel.ThrowIfCancellationRequested();
                    decoding();
                }).Text;
            }
        }

        void WaitForWake(CancellationToken cancel)
        {
#if TEST_BUILD
            // An unattended test executable can never activate a physical mic.
            if (simulated)
            {
                WaitHandle.WaitAny(new WaitHandle[] { cancel.WaitHandle, wake });
                cancel.ThrowIfCancellationRequested();
                return;
            }
#endif
            var language = SpeechRecognitionEngine.InstalledRecognizers().FirstOrDefault(r => r.Culture.TwoLetterISOLanguageName == "en");
            if (language == null) throw new InvalidDataException("Install an offline English speech recognizer to use the wake phrase.");
            var complete = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
#if VOICE_PROBE
            using (var silence = mock == "silence" ? new QuietRoom(cancel) : null)
#endif
            using (var detector = new SpeechRecognitionEngine(language))
            {
                var phrase = new GrammarBuilder { Culture = language.Culture };
                phrase.Append("hey calendar");
                detector.LoadGrammar(new Grammar(phrase));
                bool heard = false;
                detector.SpeechRecognized += (s, e) => {
                    if (e.Result.Confidence >= 0.80f && e.Result.Text.Equals("hey calendar", StringComparison.OrdinalIgnoreCase))
                    { heard = true; complete.TrySetResult(true); }
                };
                detector.RecognizeCompleted += (s, e) => complete.TrySetResult(true);
#if TEST_BUILD
#if VOICE_PROBE
                if (silence != null) detector.SetInputToAudioStream(silence, new System.Speech.AudioFormat.SpeechAudioFormatInfo(
                    16000, System.Speech.AudioFormat.AudioBitsPerSample.Sixteen, System.Speech.AudioFormat.AudioChannel.Mono));
                else
#endif
                    detector.SetInputToWaveFile(ClipPath("wake"));
#else
                detector.SetInputToDefaultAudioDevice();
#endif
                detector.RecognizeAsync(RecognizeMode.Multiple);
                try { complete.Task.Wait(cancel); }
                finally { detector.RecognizeAsyncCancel(); }
                if (!heard) throw new InvalidDataException("Wake listening stopped. Tap Speak or try again in Settings.");
            }
        }

        static void Say(string text, CancellationToken cancel)
        {
            if (String.IsNullOrWhiteSpace(text)) return;
            if (text.Length > 500) text = text.Substring(0, 460) + ". More on the display.";
            var complete = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
#if TEST_BUILD
            using (var silent = new MemoryStream())
#endif
            using (var voice = new SpeechSynthesizer())
            {
                var installed = voice.GetInstalledVoices().FirstOrDefault(v => v.Enabled && v.VoiceInfo.Culture.TwoLetterISOLanguageName == "en");
                if (installed == null) throw new InvalidDataException("Spoken replies need an installed English voice.");
                voice.SelectVoice(installed.VoiceInfo.Name);
#if TEST_BUILD
                voice.SetOutputToWaveStream(silent);
#else
                voice.SetOutputToDefaultAudioDevice();
#endif
                Exception problem = null;
                voice.SpeakCompleted += (s, e) => { problem = e.Error; complete.TrySetResult(true); };
                voice.SpeakAsync(text);
                try { complete.Task.Wait(cancel); }
                finally { voice.SpeakAsyncCancelAll(); }
#if TEST_BUILD
                voice.SetOutputToNull();
                if (silent.Length < 1000) throw new InvalidDataException("The installed voice produced no audio.");
#endif
                if (problem != null) throw new InvalidDataException("Check the Windows voice and audio output.");
            }
        }
    }
}
