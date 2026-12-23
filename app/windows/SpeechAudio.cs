using System;
using System.IO;
using System.Text;

namespace WarmModern
{
    // One utterance, 16 kHz mono signed PCM. The mic and synthetic fixtures feed
    // the same 50 ms frames. Silence never reaches Whisper.
    internal sealed class SpeechAudio : IDisposable
    {
        public const int FrameBytes = 1600;
        const int Frames = 160; // hard limit of eight seconds
        readonly byte[] pcm = new byte[FrameBytes * Frames];
        int used, voiced, silent;
        public int TailMilliseconds { get { return silent * 50; } }
        public bool Speech { get { return voiced >= 3; } }

        public bool Push(byte[] bytes, int start, int length)
        {
            if (length < 2 || length > FrameBytes || (length & 1) != 0 || used + length > pcm.Length)
                throw new InvalidDataException("The microphone returned an invalid frame.");
            Buffer.BlockCopy(bytes, start, pcm, used, length);
            long power = 0;
            for (int n = used; n < used + length; n += 2)
            {
                int s = (short)(pcm[n] | pcm[n + 1] << 8);
                power += s * s;
            }
            used += length;
            if (power > (long)length / 2 * 180 * 180) { voiced++; silent = 0; }
            else silent++;
            return used >= pcm.Length || (Speech && silent >= 12) || (!Speech && used >= FrameBytes * 80);
        }

        public void Write(Stream target)
        {
            using (var wave = new BinaryWriter(target, Encoding.ASCII, true))
            {
                wave.Write(Encoding.ASCII.GetBytes("RIFF"));
                wave.Write(36 + used);
                wave.Write(Encoding.ASCII.GetBytes("WAVEfmt "));
                wave.Write(16);
                wave.Write((short)1);
                wave.Write((short)1);
                wave.Write(16000);
                wave.Write(32000);
                wave.Write((short)2);
                wave.Write((short)16);
                wave.Write(Encoding.ASCII.GetBytes("data"));
                wave.Write(used);
                wave.Write(pcm, 0, used);
            }
        }

#if TEST_BUILD
        public int DurationMilliseconds { get { return used / 32; } }

        public static SpeechAudio Sample(byte[] data)
        {
            if (data.Length < 44 || data.Length > 300000 || Encoding.ASCII.GetString(data, 0, 4) != "RIFF" ||
                Encoding.ASCII.GetString(data, 8, 8) != "WAVEfmt " || BitConverter.ToInt16(data, 20) != 1 ||
                BitConverter.ToInt16(data, 22) != 1 || BitConverter.ToInt32(data, 24) != 16000 ||
                BitConverter.ToInt16(data, 34) != 16) throw new InvalidDataException("Expected 16 kHz mono PCM16.");
            int chunk = 12;
            while (chunk + 8 <= data.Length)
            {
                int length = BitConverter.ToInt32(data, chunk + 4);
                if (length < 0 || length > data.Length - chunk - 8) break;
                if (Encoding.ASCII.GetString(data, chunk, 4) == "data")
                {
                    var audio = new SpeechAudio();
                    for (int offset = 0; offset < length; offset += FrameBytes)
                        if (audio.Push(data, chunk + 8 + offset, Math.Min(FrameBytes, length - offset))) break;
                    return audio;
                }
                chunk += 8 + length + length % 2;
            }
            throw new InvalidDataException("Missing speech data.");
        }
#endif
        public void Dispose() { Array.Clear(pcm, 0, pcm.Length); }
    }
}
