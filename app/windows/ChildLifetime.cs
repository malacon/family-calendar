using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

namespace WarmModern
{
    // Closing the handle also stops a model or sharing process after a crash.
    internal static class ChildLifetime
    {
        const uint KillOnJobClose = 0x2000;
        const int ExtendedLimitInformation = 9;

        // JOBOBJECT_EXTENDED_LIMIT_INFORMATION from winnt.h, with the
        // basic limits and IO_COUNTERS laid out sequentially.
        [StructLayout(LayoutKind.Sequential)]
        struct Limits
        {
            public long ProcessTime, JobTime;
            public uint Flags;
            public UIntPtr MinWorkingSet, MaxWorkingSet;
            public uint ActiveProcessLimit;
            public UIntPtr Affinity;
            public uint PriorityClass, SchedulingClass;
            public ulong Reads, Writes, Other, BytesRead, BytesWritten, OtherBytes;
            public UIntPtr ProcessMemory, JobMemory, PeakProcessMemory, PeakJobMemory;
        }

        [DllImport("kernel32.dll", EntryPoint = "CreateJobObjectW", ExactSpelling = true)]
        static extern SafeFileHandle CreateJobObject(IntPtr attributes, IntPtr name);

        [DllImport("kernel32.dll")]
        static extern bool SetInformationJobObject(SafeFileHandle job, int kind, ref Limits limits, int size);

        [DllImport("kernel32.dll")]
        static extern bool AssignProcessToJobObject(SafeFileHandle job, IntPtr process);

        public static SafeFileHandle Attach(Process child)
        {
            var handle = CreateJobObject(IntPtr.Zero, IntPtr.Zero);
            try
            {
                var limits = new Limits { Flags = KillOnJobClose };
                if (handle.IsInvalid ||
                    !SetInformationJobObject(handle, ExtendedLimitInformation, ref limits, Marshal.SizeOf(limits)) ||
                    !AssignProcessToJobObject(handle, child.Handle))
                    throw new InvalidOperationException("Windows could not keep this helper tied to the display.");
                return handle;
            }
            catch
            {
                handle.Dispose();
                throw;
            }
        }
    }
}
