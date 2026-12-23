<#
.SYNOPSIS
    Manage a daily Spot Verifier startup check on a Windows test PC.
.DESCRIPTION
    Status is read-only. Install and Undo require an administrator.
    Install disables svsvc now and checks it daily at 9 AM local time.
    Undo removes the task and restores the startup type recorded at install.
    This disables a file-system corruption check. It does not activate Windows.
    No service is forcibly stopped and the PC is never restarted.
#>
[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [ValidateSet('Status', 'Install', 'Undo')]
    [string]$Mode = 'Status'
)

$ErrorActionPreference = 'Stop'
$name = 'Test PC - Spot Verifier startup check'
$label = 'Check svsvc daily at 09:00. Original startup type: '
$key = 'HKLM:\SYSTEM\CurrentControlSet\Services\svsvc'

function Assert-Administrator {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = [Security.Principal.WindowsPrincipal]::new($identity)
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Run Install or Undo in an administrator PowerShell window.'
    }
}

# Keep the scheduled action self-contained. A privileged task must never
# execute a writable copy of this file from a user folder.
$check = {
    $ErrorActionPreference = 'Stop'
    if ((Get-ItemPropertyValue -LiteralPath 'HKLM:\SYSTEM\CurrentControlSet\Services\svsvc' -Name Start) -ne 4) {
        Set-Service -Name svsvc -StartupType Disabled
    }
}

if ($Mode -ne 'Status') { Assert-Administrator }
$service = Get-Service -Name svsvc
$task = Get-ScheduledTask -TaskPath '\' | Where-Object TaskName -eq $name
if ($Mode -eq 'Status') {
    [pscustomobject]@{
        Service = $service.DisplayName
        StartupType = $service.StartType
        RegistryStart = Get-ItemPropertyValue -LiteralPath $key -Name Start
        DailyTask = if ($task) { $task.State } else { 'Not installed' }
    }
    return
}

if ($task) {
    if ($task.Description -notmatch ('^' + [regex]::Escape($label) + '(Manual|Automatic|Disabled)$')) {
        throw 'Another task has this name. No changes were made.'
    }
    $original = $Matches[1]
}

if ($Mode -eq 'Undo') {
    if (-not $task) { Write-Output 'No task to undo.'; return }
    Disable-ScheduledTask -InputObject $task | Out-Null
    if ((Get-ScheduledTask -TaskPath '\' -TaskName $name).State -eq 'Running') {
        Stop-ScheduledTask -InputObject $task
    }
    Set-Service -Name svsvc -StartupType $original
    Unregister-ScheduledTask -InputObject $task -Confirm:$false
    Write-Output "Removed the task and restored svsvc to $original."
    return
}

Write-Warning 'Disabling Spot Verifier prevents Windows from using it to check for file-system corruption.'
if (-not $task) {
    $original = [string]$service.StartType
    if ($original -notin 'Manual', 'Automatic', 'Disabled') { throw 'Unexpected startup type.' }
    $command = $check.ToString().Trim() -replace '\r?\n\s*', '; '
    $exe = Join-Path ([Environment]::SystemDirectory) 'WindowsPowerShell\v1.0\powershell.exe'
    $action = New-ScheduledTaskAction -Execute $exe -Argument ('-NoProfile -NonInteractive -Command "' + $command + '"')
    $trigger = New-ScheduledTaskTrigger -Daily -At '09:00'
    # A boundary without a UTC offset follows the PC's local daylight saving time.
    $trigger.StartBoundary = [DateTime]::Today.AddHours(9).ToString('s')
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
    $account = New-ScheduledTaskPrincipal -UserId 'S-1-5-18' -LogonType ServiceAccount
    Register-ScheduledTask -TaskName $name -TaskPath '\' -Description ($label + $original) `
        -Action $action -Trigger $trigger -Settings $settings -Principal $account | Out-Null
} elseif ($task.State -eq 'Disabled') {
    Enable-ScheduledTask -InputObject $task | Out-Null
}
& $check
Write-Output 'Spot Verifier startup is disabled. The daily check is scheduled for 9 AM local time.'
