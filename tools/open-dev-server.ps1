param([switch]$Editor)

$ErrorActionPreference = "Stop"
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Manifest = Get-Content -Raw -LiteralPath (Join-Path $ProjectRoot "forge.project.json") | ConvertFrom-Json
$Port = $Manifest.devPort
$BaseUrl = "http://127.0.0.1:${Port}"
$Url = if ($Editor) { "${BaseUrl}/?editor" } else { "${BaseUrl}/" }

function Test-ProjectReady {
  try {
    $Response = Invoke-RestMethod -Uri "${BaseUrl}/__forge/identity" -Headers @{ "X-Forge-Request" = "1" } -TimeoutSec 2
    return $Response.project.root -and ([IO.Path]::GetFullPath($Response.project.root) -ieq $ProjectRoot)
  } catch {
    return $false
  }
}

if (-not (Test-ProjectReady)) {
  $EngineLauncher = (Resolve-Path (Join-Path $ProjectRoot "../../Forge-WebGPU/tools/forge.ts")).Path
  $LogDir = Join-Path $ProjectRoot ".forge/dev-server"
  New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
  $OutLog = Join-Path $LogDir "stdout.log"
  $ErrLog = Join-Path $LogDir "stderr.log"
  $Server = Start-Process -FilePath "node.exe" `
    -ArgumentList @(('"{0}"' -f $EngineLauncher), "dev", "--project", ".") `
    -WorkingDirectory $ProjectRoot -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput $OutLog -RedirectStandardError $ErrLog

  $Deadline = [DateTime]::UtcNow.AddSeconds(60)
  while (-not (Test-ProjectReady)) {
    if ($Server.HasExited -or [DateTime]::UtcNow -ge $Deadline) {
      throw "FPS Sandbox did not start on port $Port. See $OutLog and $ErrLog."
    }
    Start-Sleep -Milliseconds 250
  }
}

Start-Process $Url
Write-Host "Opened $Url ($($Manifest.name))"
