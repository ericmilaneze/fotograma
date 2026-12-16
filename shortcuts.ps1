$ErrorActionPreference = 'Stop'
$exe = (Get-Item -LiteralPath (Join-Path $PSScriptRoot 'release\win-unpacked\Fotograma.exe')).FullName
$icon = (Get-Item -LiteralPath (Join-Path $PSScriptRoot 'icon.ico')).FullName
$version = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
$shell = New-Object -ComObject WScript.Shell
foreach ($folder in 'DesktopDirectory', 'Programs') {
    $path = Join-Path ([Environment]::GetFolderPath($folder)) 'Fotograma.lnk'
    $link = $shell.CreateShortcut($path)
    if ((Test-Path -LiteralPath $path) -and $link.TargetPath -ne $exe) {
        throw "Existing shortcut points to another installation: $path"
    }
    $link.TargetPath = $exe
    $link.WorkingDirectory = Split-Path -Parent $exe
    $link.Arguments = ''
    $link.IconLocation = "$icon,0"
    $link.Description = "Fotograma v$version"
    $link.Save()
    $saved = $shell.CreateShortcut($path)
    if ($saved.TargetPath -ne $exe -or $saved.Arguments -or $saved.Description -ne $link.Description) {
        throw "Could not verify shortcut: $path"
    }
    Write-Output "OK: $path -> $exe (v$version)"
}
