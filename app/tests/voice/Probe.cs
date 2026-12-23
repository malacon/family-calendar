#if VOICE_PROBE
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

namespace WarmModern
{
    // Test-only. Take transient snapshots of the test host and its private
    // decoder. Only count matching PIDs. No addresses, ports or packets logged.
    internal static class VoiceProbe
    {
        static readonly Stopwatch Clock = Stopwatch.StartNew();
        static readonly object Gate = new object();
        static bool enabled;
        static int checkedSamples, sockets;
        static long peak;

        [DllImport("iphlpapi.dll")]
        static extern int GetExtendedTcpTable(IntPtr block, ref int bytes, bool sort, int family, int type, int reserved);
        [DllImport("iphlpapi.dll")]
        static extern int GetExtendedUdpTable(IntPtr block, ref int bytes, bool sort, int family, int type, int reserved);

        // Windows SDK MIB_{TCP,UDP}[6]ROW_OWNER_PID. The PID is the final DWORD.
        static int Count(int own, int family, bool tcp, int stride)
        {
            int bytes = 16384, count = 0;
            for (int i = 0; i < 4 && bytes <= 16777216; i++)
            {
                IntPtr block = Marshal.AllocHGlobal(bytes);
                try
                {
                    int code = tcp ? GetExtendedTcpTable(block, ref bytes, false, family, 5, 0)
                                   : GetExtendedUdpTable(block, ref bytes, false, family, 1, 0);
                    if (code == 122) continue;
                    if (code != 0) throw new InvalidOperationException("Unable to check test process endpoints.");
                    int rows = Marshal.ReadInt32(block);
                    if (rows < 0 || rows > (bytes - 4) / stride) throw new InvalidDataException("Unexpected network table layout.");
                    for (int row = 1; row <= rows; row++)
                        if (Marshal.ReadInt32(block, stride * row) == own) count++;
                    return count;
                }
                finally { Marshal.FreeHGlobal(block); }
            }
            throw new InvalidOperationException("Network table changed during test.");
        }

        static int Endpoints(int id)
        {
            return Count(id, 2, true, 24) + Count(id, 23, true, 56) +
                   Count(id, 2, false, 12) + Count(id, 23, false, 28);
        }

        public static void Sample(int id, long ram)
        {
            lock (Gate)
            {
                if (!enabled) return;
                sockets += Endpoints(id);
                checkedSamples++;
                peak = Math.Max(peak, ram);
            }
        }

        public static object Read(bool start, bool running)
        {
            lock (Gate)
            using (var host = Process.GetCurrentProcess())
            {
                if (start) { checkedSamples = sockets = 0; peak = 0; enabled = true; }
                return new { clock = Clock.ElapsedMilliseconds, cpu = host.TotalProcessorTime.TotalMilliseconds,
                    ram = host.WorkingSet64, cores = Environment.ProcessorCount, checks = checkedSamples,
                    endpoints = sockets, peak, hostSockets = Endpoints(host.Id), running };
            }
        }
    }

    // Exercise the installed wake detector on a paced 16 kHz PCM16 stream.
    // There is no hardware capture path in the test binary.
    internal sealed class QuietRoom : MemoryStream
    {
        readonly CancellationToken cancel;
        public QuietRoom(CancellationToken cancel) : base(new byte[32000 * 20]) { this.cancel = cancel; }
        public override int Read(byte[] buffer, int offset, int count)
        {
            int size = Math.Min(count, 3200);
            if (cancel.WaitHandle.WaitOne(size / 32)) return 0;
            return base.Read(buffer, offset, size);
        }
    }
}
#endif
