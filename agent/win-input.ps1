param(
  [string]$Action,
  [int]$X = 0,
  [int]$Y = 0,
  [string]$Text = "",
  [string]$Key = "",
  [string]$Direction = "down",
  [int]$Amount = 3
)

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinInput {
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, IntPtr dwExtraInfo);
    public const uint LEFTDOWN   = 0x0002;
    public const uint LEFTUP     = 0x0004;
    public const uint RIGHTDOWN  = 0x0008;
    public const uint RIGHTUP    = 0x0010;
    public const uint WHEEL      = 0x0800;
}
"@
Add-Type -AssemblyName System.Windows.Forms

switch ($Action) {
  "left_click" {
    [WinInput]::SetCursorPos($X, $Y)
    Start-Sleep -Milliseconds 80
    [WinInput]::mouse_event([WinInput]::LEFTDOWN, 0, 0, 0, [IntPtr]::Zero)
    Start-Sleep -Milliseconds 50
    [WinInput]::mouse_event([WinInput]::LEFTUP,   0, 0, 0, [IntPtr]::Zero)
  }
  "right_click" {
    [WinInput]::SetCursorPos($X, $Y)
    Start-Sleep -Milliseconds 80
    [WinInput]::mouse_event([WinInput]::RIGHTDOWN, 0, 0, 0, [IntPtr]::Zero)
    Start-Sleep -Milliseconds 50
    [WinInput]::mouse_event([WinInput]::RIGHTUP,   0, 0, 0, [IntPtr]::Zero)
  }
  "double_click" {
    [WinInput]::SetCursorPos($X, $Y)
    Start-Sleep -Milliseconds 80
    [WinInput]::mouse_event([WinInput]::LEFTDOWN, 0, 0, 0, [IntPtr]::Zero)
    [WinInput]::mouse_event([WinInput]::LEFTUP,   0, 0, 0, [IntPtr]::Zero)
    Start-Sleep -Milliseconds 100
    [WinInput]::mouse_event([WinInput]::LEFTDOWN, 0, 0, 0, [IntPtr]::Zero)
    [WinInput]::mouse_event([WinInput]::LEFTUP,   0, 0, 0, [IntPtr]::Zero)
  }
  "mouse_move" {
    [WinInput]::SetCursorPos($X, $Y)
  }
  "type" {
    # Escape special SendKeys chars
    $escaped = $Text -replace '([+^%~(){}])', '{$1}'
    [System.Windows.Forms.SendKeys]::SendWait($escaped)
  }
  "key" {
    $map = @{
      "Return"       = "{ENTER}"
      "Tab"          = "{TAB}"
      "Escape"       = "{ESC}"
      "BackSpace"    = "{BACKSPACE}"
      "Delete"       = "{DELETE}"
      "Home"         = "{HOME}"
      "End"          = "{END}"
      "Page_Up"      = "{PGUP}"
      "Page_Down"    = "{PGDN}"
      "Left"         = "{LEFT}"
      "Right"        = "{RIGHT}"
      "Up"           = "{UP}"
      "Down"         = "{DOWN}"
      "ctrl+a"       = "^a"
      "ctrl+c"       = "^c"
      "ctrl+v"       = "^v"
      "ctrl+z"       = "^z"
      "ctrl+y"       = "^y"
      "ctrl+s"       = "^s"
      "ctrl+f"       = "^f"
      "ctrl+Home"    = "^{HOME}"
      "ctrl+End"     = "^{END}"
      "ctrl+Return"  = "^{ENTER}"
      "shift+Return" = "+{ENTER}"
      "alt+F4"       = "%{F4}"
      "super"        = "^{ESC}"
    }
    $send = if ($map.ContainsKey($Key)) { $map[$Key] } else { $Key }
    [System.Windows.Forms.SendKeys]::SendWait($send)
  }
  "scroll" {
    [WinInput]::SetCursorPos($X, $Y)
    # WHEEL: positive = up, negative = down; 120 = one click
    $delta = if ($Direction -eq "up" -or $Direction -eq "left") { $Amount * 120 } else { -$Amount * 120 }
    [WinInput]::mouse_event([WinInput]::WHEEL, 0, 0, $delta, [IntPtr]::Zero)
  }
}
