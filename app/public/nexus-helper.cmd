<# : Entelechy Nexus helper for Windows (D-060). Double-click to install; run with "uninstall" to remove.
@echo off
setlocal
set "NEXUS_SELF=%~f0"
set "NEXUS_MODE=%~1"
if "%NEXUS_MODE%"=="" set "NEXUS_MODE=install"
powershell -NoProfile -ExecutionPolicy Bypass -Command "iex ([IO.File]::ReadAllText($env:NEXUS_SELF))"
if /i not "%NEXUS_MODE%"=="run" pause
exit /b
#>

# What this does
# --------------
# Browsers never let a web app bring its own window in front of other
# windows, so this small script does that one job on Dan's PC:
#   1. It listens for "Hey Nexus" / "Yo Nexus" with Windows' own offline
#      speech recogniser (System.Speech). Nothing is recorded or sent anywhere.
#   2. When it hears one, it finds the Entelechy app window (installed from
#      Edge), restores it if minimised, brings it to the front and presses
#      Ctrl+Alt+N, which tells Entelechy to open Nexus and listen.
#   3. If Entelechy is already in front, it does nothing: the app's own
#      "Hey Nexus" handles that.
# It starts hidden when Windows signs in, and uses almost no power while idle.

$ErrorActionPreference = 'Stop'
$mode = "$env:NEXUS_MODE".ToLower()
$self = $env:NEXUS_SELF

# How sure Windows must be that it heard a wake phrase (0 to 1). Raise it if
# Entelechy pops up when nobody said "Nexus"; lower it if it misses you.
$minConfidence = 0.72
$phrases = 'hey nexus', 'yo nexus', 'hi nexus', 'okay nexus'

$folder = Join-Path $env:LOCALAPPDATA 'Entelechy'
$installed = Join-Path $folder 'nexus-helper.cmd'
$startupLink = Join-Path ([Environment]::GetFolderPath('Startup')) 'Entelechy Nexus helper.lnk'
$psExe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'

function Get-RunArguments {
  $path = $installed.Replace("'", "''")
  "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command `"`$env:NEXUS_SELF='$path'; `$env:NEXUS_MODE='run'; iex ([IO.File]::ReadAllText(`$env:NEXUS_SELF))`""
}

function Stop-Helper {
  Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
    Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -like '*nexus-helper.cmd*' -and $_.CommandLine -like "*NEXUS_MODE='run'*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

function Get-Recogniser {
  Add-Type -AssemblyName System.Speech
  $all = [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers()
  foreach ($name in 'en-GB', 'en-US') {
    $match = $all | Where-Object { $_.Culture.Name -eq $name } | Select-Object -First 1
    if ($match) { return $match }
  }
  $all | Where-Object { $_.Culture.TwoLetterISOLanguageName -eq 'en' } | Select-Object -First 1
}

if ($mode -eq 'install') {
  Write-Host 'Installing the Entelechy Nexus helper...'
  if (-not (Get-Recogniser)) {
    Write-Host ''
    Write-Host 'Windows has no English speech recogniser installed, so the helper cannot listen.'
    Write-Host 'Open Settings > Time & language > Speech, add English (United Kingdom), then run this again.'
    exit 1
  }
  Stop-Helper
  New-Item -ItemType Directory -Force -Path $folder | Out-Null
  if ($self -ne $installed) { Copy-Item -LiteralPath $self -Destination $installed -Force }
  Unblock-File -LiteralPath $installed -ErrorAction SilentlyContinue
  $shell = New-Object -ComObject WScript.Shell
  $link = $shell.CreateShortcut($startupLink)
  # conhost --headless starts PowerShell with no window at all, not even a flash at sign-in.
  $conhost = Join-Path $env:SystemRoot 'System32\conhost.exe'
  if (Test-Path $conhost) { $link.TargetPath = $conhost; $link.Arguments = "--headless `"$psExe`" " + (Get-RunArguments) }
  else { $link.TargetPath = $psExe; $link.Arguments = Get-RunArguments }
  $link.WindowStyle = 7
  $link.Description = 'Brings Entelechy to the front when you say Hey Nexus'
  $link.Save()
  Start-Process -FilePath $psExe -ArgumentList (Get-RunArguments) -WindowStyle Hidden
  Write-Host ''
  Write-Host 'Done. Say "Hey Nexus" or "Yo Nexus" and Entelechy will come to the front.'
  Write-Host 'It starts by itself when you sign in to Windows.'
  Write-Host "To remove it, run: `"$installed`" uninstall"
  exit 0
}

if ($mode -eq 'uninstall') {
  Stop-Helper
  Remove-Item -LiteralPath $startupLink -Force -ErrorAction SilentlyContinue
  if ($self -ne $installed) { Remove-Item -LiteralPath $installed -Force -ErrorAction SilentlyContinue }
  else { Start-Process cmd.exe -ArgumentList "/c timeout /t 2 >nul & del `"$installed`"" -WindowStyle Hidden }
  Write-Host 'The Entelechy Nexus helper is removed.'
  exit 0
}

if ($mode -ne 'run') { Write-Host "Unknown option '$mode'. Use install, uninstall or run."; exit 1 }

# ---------- Running in the background ----------

$fresh = $false
$mutex = New-Object System.Threading.Mutex($true, 'Local\EntelechyNexusHelper', [ref]$fresh)
if (-not $fresh) { exit 0 } # already running

Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class EntelechyWindow {
  delegate bool EnumProc(IntPtr hwnd, IntPtr data);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc fn, IntPtr data);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd, StringBuilder text, int max);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd, StringBuilder text, int max);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hwnd, int cmd);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);

  const byte CTRL = 0x11, ALT = 0x12, N = 0x4E;
  const uint UP = 0x2;

  // The installed Edge app's window: an Edge window titled "Entelechy ..."
  // without the " - Microsoft Edge" ending that ordinary browser windows have.
  public static IntPtr Find() {
    IntPtr found = IntPtr.Zero;
    EnumWindows((hwnd, data) => {
      if (!IsWindowVisible(hwnd)) return true;
      var cls = new StringBuilder(64);
      GetClassName(hwnd, cls, cls.Capacity);
      if (cls.ToString() != "Chrome_WidgetWin_1") return true;
      var title = new StringBuilder(256);
      GetWindowText(hwnd, title, title.Capacity);
      var t = title.ToString();
      if (!t.StartsWith("Entelechy") || t.Contains("Edge")) return true;
      uint pid;
      GetWindowThreadProcessId(hwnd, out pid);
      try { if (Process.GetProcessById((int)pid).ProcessName != "msedge") return true; } catch { return true; }
      found = hwnd;
      return false;
    }, IntPtr.Zero);
    return found;
  }

  public static bool InFront(IntPtr hwnd) { return GetForegroundWindow() == hwnd; }

  // Windows only lets the process that made the last key press change the
  // front window, so hold Ctrl+Alt while switching, then press N: Entelechy
  // receives Ctrl+Alt+N and opens Nexus.
  public static void Raise(IntPtr hwnd) {
    if (IsIconic(hwnd)) ShowWindow(hwnd, 9);
    keybd_event(CTRL, 0, 0, UIntPtr.Zero);
    keybd_event(ALT, 0, 0, UIntPtr.Zero);
    try {
      SetForegroundWindow(hwnd);
      Thread.Sleep(250);
      if (GetForegroundWindow() == hwnd) {
        keybd_event(N, 0, 0, UIntPtr.Zero);
        keybd_event(N, 0, UP, UIntPtr.Zero);
      }
    } finally {
      keybd_event(ALT, 0, UP, UIntPtr.Zero);
      keybd_event(CTRL, 0, UP, UIntPtr.Zero);
    }
  }
}
'@

function Open-Entelechy {
  $hwnd = [EntelechyWindow]::Find()
  if ($hwnd -eq [IntPtr]::Zero) {
    # Not open: start it from the Start menu shortcut Edge made when it was installed.
    $menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
    $link = Get-ChildItem -LiteralPath $menu -Filter 'Entelechy*.lnk' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $link) { return }
    Start-Process -FilePath $link.FullName
    for ($i = 0; $i -lt 30 -and $hwnd -eq [IntPtr]::Zero; $i++) { Start-Sleep -Milliseconds 500; $hwnd = [EntelechyWindow]::Find() }
    if ($hwnd -eq [IntPtr]::Zero) { return }
    Start-Sleep -Seconds 2 # let the app load before asking it to open Nexus
  } elseif ([EntelechyWindow]::InFront($hwnd)) {
    return # the app's own Hey Nexus handles it
  }
  [EntelechyWindow]::Raise($hwnd)
}

$info = Get-Recogniser
if (-not $info) { exit 1 }
$engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine($info)
$choices = New-Object System.Speech.Recognition.Choices
foreach ($p in $phrases) { $choices.Add($p) }
$builder = New-Object System.Speech.Recognition.GrammarBuilder
$builder.Culture = $info.Culture
$builder.Append($choices)
$builder.AppendWildcard() # words after "Hey Nexus" in the same breath
$wakeGrammar = New-Object System.Speech.Recognition.Grammar($builder)
$wakeGrammar.Name = 'wake'
$engine.LoadGrammar($wakeGrammar)
# Ordinary speech competes with the wake phrases, so "next us" or "Lexus" in
# conversation is less likely to be mistaken for Nexus.
$other = New-Object System.Speech.Recognition.DictationGrammar
$other.Name = 'other'
$other.Priority = -1
$engine.LoadGrammar($other)

$last = [DateTime]::MinValue
while ($true) {
  try {
    $engine.SetInputToDefaultAudioDevice()
    while ($true) {
      $heard = $engine.Recognize()
      if (-not $heard -or $heard.Confidence -lt $minConfidence) { continue }
      $woke = $heard.Grammar.Name -eq 'wake' -or $heard.Text -match '^\W*(hey|yo+|hi|ok|okay)\W+nexus\b'
      if (-not $woke) { continue }
      if (([DateTime]::Now - $last).TotalSeconds -lt 4) { continue }
      $last = [DateTime]::Now
      try { Open-Entelechy } catch { }
    }
  } catch {
    # No microphone (unplugged, asleep): try again shortly.
    Start-Sleep -Seconds 10
  }
}
