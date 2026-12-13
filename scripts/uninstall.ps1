# SimulAPI 2.0 - desinstallation PowerShell (utilisateur courant)
# Usage: powershell -ExecutionPolicy Bypass -File .\scripts\uninstall.ps1
# Note : la methode recommandee reste Desinstaller_SimulAPI.exe

$ErrorActionPreference = "SilentlyContinue"

$AppName = "SimulAPI"
$InstallDir = Join-Path $env:LOCALAPPDATA "Programs\SimulAPI"

Get-Process -Name "SimulAPI" -ErrorAction SilentlyContinue | Stop-Process -Force

$StartMenuFolder = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\SimulAPI"
Remove-Item -Recurse -Force $StartMenuFolder
Remove-Item -Force (Join-Path ([Environment]::GetFolderPath("Desktop")) "SimulAPI.lnk")

Remove-Item -Recurse -Force "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\SimulAPI"

$Self = $MyInvocation.MyCommand.Path
if ($Self -and $Self.StartsWith($InstallDir, [System.StringComparison]::OrdinalIgnoreCase)) {
    Start-Process -FilePath "powershell.exe" -ArgumentList @(
        "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command",
        "Start-Sleep -Seconds 2; Remove-Item -Recurse -Force '$InstallDir'"
    ) -WindowStyle Hidden
    Write-Host "$AppName sera supprime dans quelques instants."
} else {
    Remove-Item -Recurse -Force $InstallDir
    Write-Host "$AppName a ete desinstalle."
}
