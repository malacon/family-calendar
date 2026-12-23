using System;
using System.Diagnostics;
using System.IO;
using System.Threading;

namespace WarmModern
{
    // Only the synthetic fixtures in this repository. The parent process converts
    // the in-memory result to an action immediately and reports aggregate metrics.
    internal static class Benchmark
    {
        static void Main(string[] args)
        {
            var clips = new [] { "tomorrow", "week", "dinner", "chores", "add", "put", "finish", "yes", "cancel", "other", "quiet" };
            foreach (var model in new [] { "tiny", "base", "small" })
            {
                for (int pass = 0; pass < 2; pass++)
                foreach (var clip in clips)
                {
                    using (var audio = SpeechAudio.Sample(File.ReadAllBytes(Path.Combine("tests", "voice", clip + ".wav"))))
                    {
                        var timer = Stopwatch.StartNew();
                        var result = SpeechDecoder.Recognize(args[0], model, audio, CancellationToken.None);
                        Console.WriteLine(String.Join("|", model, pass, clip, timer.ElapsedMilliseconds, audio.TailMilliseconds, result.Peak,
                            Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(result.Text))));
                    }
                }
            }
        }
    }
}
