# SimulAPI 2.0 - installation PowerShell (utilisateur courant)
# Usage: powershell -ExecutionPolicy Bypass -File .\scripts\install.ps1
# Note : la methode recommandee reste 3-Version-Installable\Installer_SimulAPI.exe

$ErrorActionPreference = "Stop"

$AppName = "SimulAPI"
$Version = "2.0.0"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$AppDir = Split-Path -Parent $ScriptDir

$Candidates = @(
    (Join-Path $AppDir "SimulAPI.exe"),
    (Join-Path $AppDir "1-Version-Portable\SimulAPI.exe")
)
$ExeSource = $null
foreach ($c in $Candidates) { if (Test-Path $c) { $ExeSource = $c; break } }
if (-not $ExeSource) {
    Write-Error "Impossible de trouver SimulAPI.exe (racine ou 1-Version-Portable)."
}

$UninstallerSource = $null
foreach ($c in @(
    (Join-Path $AppDir "Desinstaller_SimulAPI.exe"),
    (Join-Path $AppDir "build\Desinstaller.exe")
)) {
    if (Test-Path $c) { $UninstallerSource = $c; break }
}

$InstallDir = Join-Path $env:LOCALAPPDATA "Programs\SimulAPI"
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
Copy-Item -Force $ExeSource (Join-Path $InstallDir "SimulAPI.exe")

$UninstallerPath = Join-Path $InstallDir "Desinstaller_SimulAPI.exe"
if ($UninstallerSource) { Copy-Item -Force $UninstallerSource $UninstallerPath }

$Readme = Join-Path $AppDir "README.md"
if (Test-Path $Readme) { Copy-Item -Force $Readme (Join-Path $InstallDir "README.md") }

$Wsh = New-Object -ComObject WScript.Shell
$StartMenuFolder = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\SimulAPI"
New-Item -ItemType Directory -Force -Path $StartMenuFolder | Out-Null

$Lnk = $Wsh.CreateShortcut((Join-Path $StartMenuFolder "SimulAPI.lnk"))
$Lnk.TargetPath = Join-Path $InstallDir "SimulAPI.exe"
$Lnk.WorkingDirectory = $InstallDir
$Lnk.Description = "$AppName $Version - Simulateur Zelio Logic"
$Lnk.IconLocation = (Join-Path $InstallDir "SimulAPI.exe") + ",0"
$Lnk.Save()

if (Test-Path $UninstallerPath) {
    $Unlnk = $Wsh.CreateShortcut((Join-Path $StartMenuFolder "Desinstaller SimulAPI.lnk"))
    $Unlnk.TargetPath = $UninstallerPath
    $Unlnk.WorkingDirectory = $InstallDir
    $Unlnk.Description = "Desinstaller $AppName"
    $Unlnk.IconLocation = $UninstallerPath + ",0"
    $Unlnk.Save()
}

try {
    $Desktop = [Environment]::GetFolderPath("Desktop")
    if ($Desktop -and (Test-Path $Desktop)) {
        $D = $Wsh.CreateShortcut((Join-Path $Desktop "SimulAPI.lnk"))
        $D.TargetPath = Join-Path $InstallDir "SimulAPI.exe"
        $D.WorkingDirectory = $InstallDir
        $D.Description = "$AppName $Version"
        $D.IconLocation = (Join-Path $InstallDir "SimulAPI.exe") + ",0"
        $D.Save()
    }
} catch { }

$UninstallKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\SimulAPI"
New-Item -Force -Path $UninstallKey | Out-Null
Set-ItemProperty -Path $UninstallKey -Name "DisplayName" -Value $AppName
Set-ItemProperty -Path $UninstallKey -Name "DisplayVersion" -Value $Version
Set-ItemProperty -Path $UninstallKey -Name "Publisher" -Value "Med Lemsyeh"
Set-ItemProperty -Path $UninstallKey -Name "URLInfoAbout" -Value "https://www.joussour.ma"
Set-ItemProperty -Path $UninstallKey -Name "InstallLocation" -Value $InstallDir
Set-ItemProperty -Path $UninstallKey -Name "DisplayIcon" -Value ((Join-Path $InstallDir "SimulAPI.exe") + ",0")
if (Test-Path $UninstallerPath) {
    Set-ItemProperty -Path $UninstallKey -Name "UninstallString" -Value ('"' + $UninstallerPath + '"')
    Set-ItemProperty -Path $UninstallKey -Name "QuietUninstallString" -Value ('"' + $UninstallerPath + '" /S')
} else {
    Set-ItemProperty -Path $UninstallKey -Name "UninstallString" -Value ('powershell.exe -ExecutionPolicy Bypass -File "' + (Join-Path $InstallDir "uninstall.ps1") + '"')
}
Set-ItemProperty -Path $UninstallKey -Name "NoModify" -Value 1 -Type DWord
Set-ItemProperty -Path $UninstallKey -Name "NoRepair" -Value 1 -Type DWord

$UninstallSrc = Join-Path $ScriptDir "uninstall.ps1"
if (Test-Path $UninstallSrc) { Copy-Item -Force $UninstallSrc (Join-Path $InstallDir "uninstall.ps1") }

Write-Host "$AppName $Version installe dans $InstallDir"
