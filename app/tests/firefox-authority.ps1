# Test fixture only. Use the NSS shipped with Playwright Firefox to make
# a brand new certificate database. No installed browser or Windows store.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Trial,
    [Parameter(Mandatory)][string]$Firefox
)
$ErrorActionPreference = 'Stop'
$directory = Get-Item -LiteralPath $Trial
$temporary = (Get-Item -LiteralPath ([IO.Path]::GetTempPath())).FullName.TrimEnd('\')
if ($directory.Parent.FullName -ne $temporary -or
    $directory.Name -notmatch '^family-calendar-qa-[a-z0-9]{6}$' -or
    ($directory.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Expected a disposable test directory.' }
$binary = Get-Item -LiteralPath $Firefox
if ($binary.Name -ne 'firefox.exe' -or $binary.Directory.Parent.Name -notmatch '^firefox-[0-9]+$') {
    throw 'Use the private Firefox build from Playwright.'
}
$dest = Join-Path $directory.FullName 'client'
[void](New-Item -ItemType Directory -Path $dest)
$ca = [Security.Cryptography.X509Certificates.X509Certificate2]::new((Join-Path $directory.FullName 'home-test-ca.pem'))
if ($ca.Subject -cne 'CN=Family Calendar temporary test CA' -or $ca.Issuer -cne $ca.Subject) {
    throw 'Expected an isolated test authority.'
}

# Same public certificate operations as the NSS certutil -A command.
# Only the child process can load this library. No change to the system path.
$env:Path = $binary.DirectoryName + ';' + $env:Path
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;

public static class TrialAuthority {
    const string NSS = "nss3.dll";
    const CallingConvention C = CallingConvention.Cdecl;
    [StructLayout(LayoutKind.Sequential)]
    struct Trust { public uint ssl, email, objectSigning; }

    [DllImport(NSS, CallingConvention=C)] static extern int NSS_InitReadWrite(byte[] directory);
    [DllImport(NSS, CallingConvention=C)] static extern int NSS_Shutdown();
    [DllImport(NSS, CallingConvention=C)] static extern int PR_GetError();
    [DllImport(NSS, CallingConvention=C)] static extern IntPtr PK11_GetInternalKeySlot();
    [DllImport(NSS, CallingConvention=C)] static extern void PK11_FreeSlot(IntPtr slot);
    [DllImport(NSS, CallingConvention=C)] static extern int PK11_NeedUserInit(IntPtr slot);
    [DllImport(NSS, CallingConvention=C)] static extern int PK11_InitPin(IntPtr slot, string previous, string initial);
    [DllImport(NSS, CallingConvention=C)] static extern IntPtr CERT_GetDefaultCertDB();
    [DllImport(NSS, CallingConvention=C)] static extern IntPtr CERT_DecodeCertFromPackage(byte[] data, int n);
    [DllImport(NSS, CallingConvention=C)] static extern int PK11_ImportCert(IntPtr slot, IntPtr cert, uint key, string name, int email);
    [DllImport(NSS, CallingConvention=C)] static extern int CERT_DecodeTrustString(out Trust trust, string flags);
    [DllImport(NSS, CallingConvention=C)] static extern int CERT_ChangeCertTrust(IntPtr db, IntPtr cert, ref Trust trust);
    [DllImport(NSS, CallingConvention=C)] static extern void CERT_DestroyCertificate(IntPtr cert);

    static void Require(bool ok, string action) {
        if (!ok) throw new InvalidOperationException(action + " failed in the Firefox test profile (" + PR_GetError() + ")");
    }

    public static void Create(string directory, byte[] der) {
        Require(NSS_InitReadWrite(Encoding.UTF8.GetBytes("sql:" + directory + "\0")) == 0, "Opening database");
        IntPtr cert = IntPtr.Zero, slot = IntPtr.Zero;
        try {
            slot = PK11_GetInternalKeySlot();
            Require(slot != IntPtr.Zero, "Opening the internal slot");
            // A brand new Firefox profile has no primary password.
            if (PK11_NeedUserInit(slot) != 0) Require(PK11_InitPin(slot, null, "") == 0, "Initializing an empty test profile");
            cert = CERT_DecodeCertFromPackage(der, der.Length);
            Require(cert != IntPtr.Zero, "Reading the trial authority");
            Require(PK11_ImportCert(slot, cert, 0, "Family Calendar trial", 0) == 0, "Importing the trial authority");
            Trust trust;
            Require(CERT_DecodeTrustString(out trust, "C,,") == 0, "Selecting TLS server authentication");
            Require(CERT_ChangeCertTrust(CERT_GetDefaultCertDB(), cert, ref trust) == 0, "Setting trial authority trust");
        } finally {
            if (cert != IntPtr.Zero) CERT_DestroyCertificate(cert);
            if (slot != IntPtr.Zero) PK11_FreeSlot(slot);
            NSS_Shutdown();
        }
    }
}
'@
[TrialAuthority]::Create($dest, $ca.RawData)
