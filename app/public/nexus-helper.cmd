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
#   4. "Hey Nexus, open my reading workspace" brings Vivaldi to the front and
#      switches to that workspace, through Vivaldi's own Quick Commands (F2).
#      "Hey Nexus, close the workspace" goes back to the tabs outside any
#      workspace (Vivaldi's Ctrl+Shift+1). Its tabs stay in the workspace.
#      It only ever types a name from the list in workspaces.txt.
# It starts hidden when Windows signs in, and uses almost no power while idle.

$ErrorActionPreference = 'Stop'
$mode = "$env:NEXUS_MODE".ToLower()
$self = $env:NEXUS_SELF

# How sure Windows must be that it heard a wake phrase (0 to 1). Raise it if
# Entelechy pops up when nobody said "Nexus"; lower it if it misses you.
$minConfidence = 0.72
$phrases = 'hey nexus', 'yo nexus', 'hi nexus', 'okay nexus'

# Vivaldi workspaces to open by voice, separated by "|", for example
# 'Work|Reading'. Installing saves them to workspaces.txt beside the installed
# helper, one name on each line, and that file can be edited later.
$myWorkspaces = ''

$folder = Join-Path $env:LOCALAPPDATA 'Entelechy'
$workspaceFile = Join-Path $folder 'workspaces.txt'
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

# Plain names only, so nothing else can be typed into Vivaldi.
function Get-SafeNames($lines) {
  @($lines | ForEach-Object { "$_".Trim() } | Where-Object { $_ -match "^[\p{L}\p{N}][\p{L}\p{N} &'\-]{0,39}$" } | Select-Object -Unique)
}

# What Dan may say for each workspace. "Math" is also "Maths".
function Get-SpokenNames($names) {
  $spoken = @{}
  foreach ($name in $names) {
    $plain = ($name -replace '&', 'and').ToLower()
    $spoken[$plain] = $name
    if ($plain -match '\bmath$') { $spoken["${plain}s"] = $name }
    if ($plain -match '\bmaths$') { $spoken[$plain.Substring(0, $plain.Length - 1)] = $name }
  }
  $spoken
}

# The workspace a sentence names, or '' to leave one, or nothing. The longest name wins.
function Find-Workspace($text, $spoken) {
  $t = "$text".ToLower()
  if ($t -match '\b(close|leave|exit)\b.*\bworkspace\b') { return '' }
  if ($t -notmatch '\bworkspace\b') { return $null }
  foreach ($key in ($spoken.Keys | Sort-Object Length -Descending)) {
    if ($t -match "(^|\W)$([regex]::Escape($key))(\W|$)") { return $spoken[$key] }
  }
  $null
}

if ($mode -eq 'test') { return } # lets the functions above be checked on their own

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
  $names = Get-SafeNames ($myWorkspaces -split '\|')
  if ($names.Count) { [IO.File]::WriteAllLines($workspaceFile, [string[]]$names) }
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
  if ($names.Count) { Write-Host "Say `"Hey Nexus, open my $($names[0]) workspace`" to switch workspace in Vivaldi." }
  Write-Host 'It starts by itself when you sign in to Windows.'
  Write-Host "To remove it, run: `"$installed`" uninstall"
  exit 0
}

if ($mode -eq 'uninstall') {
  Stop-Helper
  Remove-Item -LiteralPath $startupLink, $workspaceFile -Force -ErrorAction SilentlyContinue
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

  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint count, INPUT[] inputs, int size);

  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort vk; public ushort scan; public uint flags; public uint time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int x; public int y; public uint data; public uint flags; public uint time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] struct INPUTUNION { [FieldOffset(0)] public MOUSEINPUT mouse; [FieldOffset(0)] public KEYBDINPUT key; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public INPUTUNION u; }

  const byte SHIFT = 0x10, CTRL = 0x11, ALT = 0x12, ONE = 0x31, N = 0x4E, F2 = 0x71, ENTER = 0x0D;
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

  // Vivaldi's main window: the first one, in front-to-back order, with a title.
  public static IntPtr FindVivaldi() {
    IntPtr found = IntPtr.Zero;
    EnumWindows((hwnd, data) => {
      if (!IsWindowVisible(hwnd)) return true;
      var cls = new StringBuilder(64);
      GetClassName(hwnd, cls, cls.Capacity);
      if (cls.ToString() != "Chrome_WidgetWin_1") return true;
      var title = new StringBuilder(256);
      GetWindowText(hwnd, title, title.Capacity);
      if (title.Length == 0) return true;
      uint pid;
      GetWindowThreadProcessId(hwnd, out pid);
      try { if (Process.GetProcessById((int)pid).ProcessName != "vivaldi") return true; } catch { return true; }
      found = hwnd;
      return false;
    }, IntPtr.Zero);
    return found;
  }

  static void Press(byte key) {
    keybd_event(key, 0, 0, UIntPtr.Zero);
    keybd_event(key, 0, UP, UIntPtr.Zero);
  }

  static void Type(string text) {
    foreach (char c in text) {
      var down = new INPUT { type = 1 };
      down.u.key = new KEYBDINPUT { scan = c, flags = 4 }; // 4: the character itself, whatever the keyboard layout
      var up = down;
      up.u.key.flags = 4 | UP;
      SendInput(2, new[] { down, up }, Marshal.SizeOf(typeof(INPUT)));
    }
  }

  // Opens Quick Commands, types the name after "workspace:", so nothing but a
  // workspace can match, and presses Enter. No name leaves the workspace. It stops
  // at once if any other window comes to the front, so nothing is typed elsewhere.
  public static bool SwitchWorkspace(IntPtr hwnd, string name) {
    if (!BringToFront(hwnd, false)) return false;
    if (string.IsNullOrEmpty(name)) {
      keybd_event(CTRL, 0, 0, UIntPtr.Zero);
      keybd_event(SHIFT, 0, 0, UIntPtr.Zero);
      Press(ONE);
      keybd_event(SHIFT, 0, UP, UIntPtr.Zero);
      keybd_event(CTRL, 0, UP, UIntPtr.Zero);
      return true;
    }
    Press(F2);
    Thread.Sleep(500);
    if (GetForegroundWindow() != hwnd) return false;
    Type("workspace:" + name);
    Thread.Sleep(600);
    if (GetForegroundWindow() != hwnd) return false;
    Press(ENTER);
    return true;
  }

  public static bool InFront(IntPtr hwnd) { return GetForegroundWindow() == hwnd; }

  // Windows only lets the process that made the last key press change the
  // front window, so hold Ctrl+Alt while switching, then press N: Entelechy
  // receives Ctrl+Alt+N and opens Nexus.
  public static void Raise(IntPtr hwnd) { BringToFront(hwnd, true); }

  static bool BringToFront(IntPtr hwnd, bool callNexus) {
    if (IsIconic(hwnd)) ShowWindow(hwnd, 9);
    keybd_event(CTRL, 0, 0, UIntPtr.Zero);
    keybd_event(ALT, 0, 0, UIntPtr.Zero);
    try {
      SetForegroundWindow(hwnd);
      Thread.Sleep(250);
      bool front = GetForegroundWindow() == hwnd;
      if (front && callNexus) Press(N);
      return front;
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

function Open-Workspace($name) {
  $hwnd = [EntelechyWindow]::FindVivaldi()
  if ($hwnd -eq [IntPtr]::Zero) {
    if (-not $name) { return }
    $paths = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\vivaldi.exe', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\App Paths\vivaldi.exe'
    $exe = $paths | ForEach-Object { (Get-ItemProperty -LiteralPath $_ -ErrorAction SilentlyContinue).'(default)' } | Where-Object { $_ } | Select-Object -First 1
    if (-not $exe) { $exe = Join-Path $env:LOCALAPPDATA 'Vivaldi\Application\vivaldi.exe' }
    $exe = $exe.Trim('"')
    if (-not (Test-Path -LiteralPath $exe)) { return }
    Start-Process -FilePath $exe
    for ($i = 0; $i -lt 40 -and $hwnd -eq [IntPtr]::Zero; $i++) { Start-Sleep -Milliseconds 500; $hwnd = [EntelechyWindow]::FindVivaldi() }
    if ($hwnd -eq [IntPtr]::Zero) { return }
    Start-Sleep -Seconds 3 # let its tabs load
  }
  [void][EntelechyWindow]::SwitchWorkspace($hwnd, $name)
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

# "Hey Nexus, open my reading workspace", or just "open my reading workspace" soon after "Hey Nexus".
$spoken = @{}
if (Test-Path -LiteralPath $workspaceFile) { $spoken = Get-SpokenNames (Get-SafeNames (Get-Content -LiteralPath $workspaceFile -Encoding UTF8)) }
if ($spoken.Count) {
  foreach ($called in $true, $false) {
    $wake = New-Object System.Speech.Recognition.GrammarBuilder
    $wake.Culture = $info.Culture
    if ($called) { $wake.Append($choices) }
    $open = New-Object System.Speech.Recognition.GrammarBuilder
    $open.Culture = $info.Culture
    $open.Append((New-Object System.Speech.Recognition.Choices -ArgumentList (, [string[]]('open', 'go to', 'switch to', 'show me', 'bring up', 'take me to'))))
    $open.Append((New-Object System.Speech.Recognition.GrammarBuilder -ArgumentList (New-Object System.Speech.Recognition.Choices -ArgumentList (, [string[]]('my', 'the')))), 0, 1)
    $open.Append((New-Object System.Speech.Recognition.Choices -ArgumentList (, [string[]]$spoken.Keys)))
    $open.Append('workspace')
    $close = New-Object System.Speech.Recognition.GrammarBuilder
    $close.Culture = $info.Culture
    $close.Append((New-Object System.Speech.Recognition.Choices -ArgumentList (, [string[]]('close', 'leave', 'exit'))))
    $close.Append((New-Object System.Speech.Recognition.Choices -ArgumentList (, [string[]]('my', 'the', 'this'))))
    $close.Append('workspace')
    $wake.Append((New-Object System.Speech.Recognition.Choices -ArgumentList (, [System.Speech.Recognition.GrammarBuilder[]]($open, $close))))
    $grammar = New-Object System.Speech.Recognition.Grammar($wake)
    $grammar.Name = if ($called) { 'workspace' } else { 'workspace after' }
    $grammar.Priority = 1
    $engine.LoadGrammar($grammar)
  }
}

$last = [DateTime]::MinValue
while ($true) {
  try {
    $engine.SetInputToDefaultAudioDevice()
    while ($true) {
      $heard = $engine.Recognize()
      if (-not $heard -or $heard.Confidence -lt $minConfidence) { continue }
      if ($heard.Grammar.Name -like 'workspace*') {
        if ($heard.Grammar.Name -eq 'workspace after' -and ([DateTime]::Now - $last).TotalSeconds -gt 10) { continue }
        $name = Find-Workspace $heard.Text $spoken
        if ($null -ne $name) { try { Open-Workspace $name } catch { } }
        continue
      }
      $woke = $heard.Grammar.Name -eq 'wake' -or $heard.Text -match '^\W*(hey|yo+|hi|ok|okay)\W+nexus\b'
      if (-not $woke) { continue }
      # "Hey Nexus" with anything after it can win over the workspace it named, so the other readings are checked too.
      $name = $null
      foreach ($reading in @($heard) + @($heard.Alternates)) {
        if ($null -eq $name -and $reading.Confidence -ge 0.4 -and $reading.Text -match '\bnexus\b') { $name = Find-Workspace $reading.Text $spoken }
      }
      if ($null -ne $name) { try { Open-Workspace $name } catch { }; continue }
      if (([DateTime]::Now - $last).TotalSeconds -lt 4) { continue }
      $last = [DateTime]::Now
      try { Open-Entelechy } catch { }
    }
  } catch {
    # No microphone (unplugged, asleep): try again shortly.
    Start-Sleep -Seconds 10
  }
}
