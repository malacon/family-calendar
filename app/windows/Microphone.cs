using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

namespace WarmModern
{
#if !TEST_BUILD
    // WinMM callback events keep the driver away from managed callbacks. Four
    // buffers keep a short utterance continuous without ever opening a file.
    internal static class Microphone
    {
        const uint EventCallback = 0x50000;
        const uint Done = 1;

        [StructLayout(LayoutKind.Sequential, Pack = 2)]
        struct Format
        {
            public ushort Tag, Channels;
            public uint Rate, BytesPerSecond;
            public ushort Align, Bits, Extra;
        }

        [StructLayout(LayoutKind.Sequential)]
        struct Header
        {
            public IntPtr Buffer;
            public uint Size, Recorded;
            public UIntPtr User;
            public uint Flags, Loops;
            public IntPtr Next;
            public UIntPtr Reserved;
        }

        [DllImport("winmm.dll")]
        static extern uint waveInOpen(out IntPtr handle, uint device, ref Format format, IntPtr callback, UIntPtr user, uint flags);
        [DllImport("winmm.dll")]
        static extern uint waveInPrepareHeader(IntPtr handle, IntPtr header, uint size);
        [DllImport("winmm.dll")]
        static extern uint waveInAddBuffer(IntPtr handle, IntPtr header, uint size);
        [DllImport("winmm.dll")]
        static extern uint waveInStart(IntPtr handle);
        [DllImport("winmm.dll")]
        static extern uint waveInReset(IntPtr handle);
        [DllImport("winmm.dll")]
        static extern uint waveInUnprepareHeader(IntPtr handle, IntPtr header, uint size);
        [DllImport("winmm.dll")]
        static extern uint waveInClose(IntPtr handle);

        static void Check(uint error)
        {
            if (error != 0) throw new InvalidDataException("Can’t use the microphone. Check Windows microphone access for desktop apps.");
        }

        public static void Capture(SpeechAudio audio, CancellationToken cancel)
        {
            var format = new Format { Tag = 1, Channels = 1, Rate = 16000, BytesPerSecond = 32000, Align = 2, Bits = 16 };
            var buffers = new IntPtr[4];
            var frame = new byte[SpeechAudio.FrameBytes];
            uint size = (uint)Marshal.SizeOf(typeof(Header));
            int prepared = 0;
            using (var signal = new AutoResetEvent(false))
            {
                IntPtr device;
                cancel.ThrowIfCancellationRequested();
                Check(waveInOpen(out device, UInt32.MaxValue, ref format, signal.SafeWaitHandle.DangerousGetHandle(), UIntPtr.Zero, EventCallback));
                try
                {
                    for (int i = 0; i < buffers.Length; i++)
                    {
                        buffers[i] = Marshal.AllocHGlobal((int)size + frame.Length);
                        var header = new Header { Buffer = IntPtr.Add(buffers[i], (int)size), Size = (uint)frame.Length };
                        Marshal.StructureToPtr(header, buffers[i], false);
                        Check(waveInPrepareHeader(device, buffers[i], size));
                        prepared++;
                        Check(waveInAddBuffer(device, buffers[i], size));
                    }
                    int current = 0;
                    var ready = new WaitHandle[] { cancel.WaitHandle, signal };
                    cancel.ThrowIfCancellationRequested();
                    Check(waveInStart(device));
                    while (true)
                    {
                        cancel.ThrowIfCancellationRequested();
                        var address = buffers[current];
                        var block = (Header)Marshal.PtrToStructure(address, typeof(Header));
                        if ((block.Flags & Done) == 0)
                        {
                            if (WaitHandle.WaitAny(ready, 1800) == WaitHandle.WaitTimeout)
                                throw new InvalidDataException("The microphone stopped responding.");
                            continue;
                        }
                        if (block.Recorded > frame.Length || block.Recorded < 2)
                            throw new InvalidDataException("Check the microphone and try again.");
                        Marshal.Copy(block.Buffer, frame, 0, (int)block.Recorded);
                        if (audio.Push(frame, 0, (int)block.Recorded)) return;
                        current = (current + 1) % buffers.Length;
                        Check(waveInAddBuffer(device, address, size));
                    }
                }
                finally
                {
                    Array.Clear(frame, 0, frame.Length);
                    waveInReset(device);
                    for (int i = 0; i < buffers.Length; i++)
                    {
                        if (buffers[i] == IntPtr.Zero) continue;
                        // Do not free memory a failed driver might still own.
                        if (i < prepared && waveInUnprepareHeader(device, buffers[i], size) != 0) continue;
                        Marshal.Copy(frame, 0, IntPtr.Add(buffers[i], (int)size), frame.Length);
                        Marshal.FreeHGlobal(buffers[i]);
                    }
                    waveInClose(device);
                }
            }
        }
    }
#endif
}
