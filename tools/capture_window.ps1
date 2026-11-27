param(
  [string]$ProcessName = 'valence_app',
  [string]$Out = 'C:\Users\Mizauka\Desktop\The-Valence-Project\.shots\windows-live.png',
  [int]$Width = 1440,
  [int]$Height = 900
)
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class WinCap {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdcBlt, uint nFlags);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
}
'@
$p = Get-Process -Name $ProcessName -ErrorAction Stop | Select-Object -First 1
$h = [IntPtr]$p.MainWindowHandle
[WinCap]::SetForegroundWindow($h) | Out-Null
[WinCap]::MoveWindow($h, 10, 10, $Width, $Height, $true) | Out-Null
Start-Sleep -Milliseconds 900
$wr = New-Object WinCap+RECT
$cr = New-Object WinCap+RECT
[WinCap]::GetWindowRect($h, [ref]$wr) | Out-Null
[WinCap]::GetClientRect($h, [ref]$cr) | Out-Null
Write-Output "window=$($wr.Right - $wr.Left)x$($wr.Bottom - $wr.Top) client=$($cr.Right)x$($cr.Bottom)"
$bmp = New-Object System.Drawing.Bitmap($cr.Right, $cr.Bottom)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $g.GetHdc()
$ok = [WinCap]::PrintWindow($h, $hdc, 1)
$g.ReleaseHdc($hdc)
$g.Dispose()
Write-Output "print=$ok"
$dir = Split-Path -Parent $Out
if (!(Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Get-Item $Out | Select-Object FullName, Length
