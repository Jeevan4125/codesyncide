param(
  [Parameter(Mandatory = $true)][ValidateSet('attach', 'resize', 'hide', 'show')][string]$Action,
  [Parameter(Mandatory = $true)][int]$ProcessId,
  [string]$AvdName,
  [string]$WindowTitle,
  [string]$ParentHandle,
  [int]$X = 0,
  [int]$Y = 0,
  [int]$Width = 1,
  [int]$Height = 1
)

$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;

public static class CodeSyncAndroidWindowHost {
  public delegate bool EnumWindowsProc(IntPtr window, IntPtr state);

  [DllImport("user32.dll")]
  public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr state);
  [DllImport("user32.dll")]
  public static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetWindowText(IntPtr window, StringBuilder text, int count);
  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
  [DllImport("user32.dll")]
  public static extern IntPtr SetParent(IntPtr child, IntPtr parent);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")]
  public static extern IntPtr GetWindowLongPtr(IntPtr window, int index);
  [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")]
  public static extern IntPtr SetWindowLongPtr(IntPtr window, int index, IntPtr value);
  [DllImport("user32.dll", SetLastError = true)]
  public static extern bool SetWindowPos(IntPtr window, IntPtr insertAfter, int x, int y, int width, int height, uint flags);
  [DllImport("user32.dll")]
  public static extern bool ShowWindow(IntPtr window, int command);
}
'@

function Find-TargetWindow([bool]$IncludeHidden = $false) {
  $script:found = [IntPtr]::Zero
  $script:titleFragment = if ($WindowTitle) { $WindowTitle } else { $AvdName }
  $script:includeHidden = $IncludeHidden
  $callback = [CodeSyncAndroidWindowHost+EnumWindowsProc]{
    param([IntPtr]$window, [IntPtr]$state)
    if (-not $script:includeHidden -and -not [CodeSyncAndroidWindowHost]::IsWindowVisible($window)) { return $true }
    $text = New-Object System.Text.StringBuilder 512
    [void][CodeSyncAndroidWindowHost]::GetWindowText($window, $text, $text.Capacity)
    $titleMatches = $script:titleFragment -and
      $text.ToString().IndexOf($script:titleFragment, [StringComparison]::OrdinalIgnoreCase) -ge 0
    $processMatches = $false
    if ($WindowTitle) {
      [uint32]$ownerProcessId = 0
      [void][CodeSyncAndroidWindowHost]::GetWindowThreadProcessId($window, [ref]$ownerProcessId)
      $processMatches = $ownerProcessId -eq $ProcessId
    }
    if (($WindowTitle -and $processMatches -and $titleMatches) -or (-not $WindowTitle -and $titleMatches)) {
      $script:found = $window
      return $false
    }
    return $true
  }
  [void][CodeSyncAndroidWindowHost]::EnumWindows($callback, [IntPtr]::Zero)
  return $found
}

if (-not $WindowTitle -and -not $AvdName) {
  throw 'A target window title or AVD name is required.'
}

$window = [IntPtr]::Zero
if ($Action -in @('attach', 'resize', 'show')) {
  $deadline = (Get-Date).AddSeconds(30)
  do {
    $window = Find-TargetWindow $true
    if ($window -ne [IntPtr]::Zero) { break }
    Start-Sleep -Milliseconds 250
  } while ((Get-Date) -lt $deadline)
  if ($window -eq [IntPtr]::Zero) {
    $target = if ($WindowTitle) { $WindowTitle } else { "AVD '$AvdName'" }
    throw "No native window was found for $target."
  }
}

if ($Action -eq 'attach') {
  if ($Width -lt 1 -or $Height -lt 1) { throw 'Emulator window bounds must be positive.' }
  $parent = [IntPtr]::new([Int64]::Parse($ParentHandle))
  $style = [Int64][CodeSyncAndroidWindowHost]::GetWindowLongPtr($window, -16)
  $style = ($style -bor 0x40000000) -band (-bnot 0x80000000) -band (-bnot 0x00C00000) -band (-bnot 0x00080000)
  [void][CodeSyncAndroidWindowHost]::SetWindowLongPtr($window, -16, [IntPtr]::new($style))
  [void][CodeSyncAndroidWindowHost]::SetParent($window, $parent)
}

if ($Action -eq 'hide') {
  $deadline = (Get-Date).AddSeconds(25)
  do {
    $window = Find-TargetWindow $true
    if ($window -ne [IntPtr]::Zero) { break }
    Start-Sleep -Milliseconds 250
  } while ((Get-Date) -lt $deadline)
  if ($window -eq [IntPtr]::Zero) { throw "No native emulator window appeared for AVD '$AvdName'." }
  [void][CodeSyncAndroidWindowHost]::ShowWindow($window, 0)
  exit 0
}

if ($Action -in @('attach', 'show')) {
  [void][CodeSyncAndroidWindowHost]::ShowWindow($window, 5)
}

if ($Action -in @('attach', 'resize', 'show')) {
  if (-not [CodeSyncAndroidWindowHost]::SetWindowPos($window, [IntPtr]::Zero, $X, $Y, $Width, $Height, 0x0010 -bor 0x0040)) {
    throw "SetWindowPos failed with Win32 error $([Runtime.InteropServices.Marshal]::GetLastWin32Error())."
  }
}
