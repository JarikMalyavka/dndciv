$ErrorActionPreference = 'Stop'
$runtime = Join-Path $PSScriptRoot '.runtime'
$stage = Join-Path $PSScriptRoot ('.runtime-' + [guid]::NewGuid())

try {
    if (Test-Path -LiteralPath $runtime) {
        throw "Incomplete portable Python folder: $runtime. Rename it and try again."
    }
    Write-Host 'Preparing portable Python (first launch only; internet required)...'
    New-Item -ItemType Directory -Path $stage, "$stage\download", "$stage\extracted" | Out-Null
    $archive = "$stage\download\python.zip"
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    # shortcut: portable Python targets Windows x64, add native archives if other architectures are needed.
    Invoke-WebRequest -UseBasicParsing -Uri 'https://www.python.org/ftp/python/3.14.9/python-3.14.9-embed-amd64.zip' -OutFile $archive
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne '3c01d7cfc666f746a6f064f60fb2156ab0ec464d3d738ab796371a46a9bb24a2') {
        throw 'Portable Python download failed SHA-256 verification. Please try again.'
    }
    Expand-Archive -LiteralPath $archive -DestinationPath "$stage\extracted"
    Move-Item -LiteralPath "$stage\extracted" -Destination $runtime
    Write-Host 'Portable Python ready. Nothing was installed system-wide.'
} catch {
    Write-Host "Setup failed: $_"
    exit 1
} finally {
    if (Test-Path -LiteralPath $stage) {
        Remove-Item -LiteralPath $stage -Recurse -Force
    }
}
