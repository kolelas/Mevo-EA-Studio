<#
.SYNOPSIS
Mevo Strategy Lab — Local Windows MetaEditor Compiler Bridge
Runs a lightweight local HTTP server that receives .mq5 source files, invokes
metaeditor64.exe /compile, parses compiler log diagnostics, and returns the
real compilation result.
#>

param(
  [int]$Port = 8787,
  [string]$MetaEditorPath = "C:\Program Files\MetaTrader 5\metaeditor64.exe"
)

if (-not (Test-Path $MetaEditorPath)) {
  Write-Error "MetaEditor executable not found at '$MetaEditorPath'. Pass -MetaEditorPath to specify your installation."
  exit 1
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$Port/")
$listener.Start()
Write-Host "Mevo MetaEditor Compiler Bridge listening on http://127.0.0.1:$Port"

$workDir = Join-Path $env:TEMP "mevo-mql5-compile"
New-Item -ItemType Directory -Force -Path $workDir | Out-Null

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $req = $ctx.Request
  $res = $ctx.Response

  try {
    if ($req.HttpMethod -eq "POST" -and $req.Url.AbsolutePath -eq "/compile") {
      $reader = New-Object System.IO.StreamReader($req.InputStream, $req.ContentEncoding)
      $body = $reader.ReadToEnd() | ConvertFrom-Json
      $fileName = if ($body.fileName) { [System.IO.Path]::GetFileName($body.fileName) } else { "MevoStrategy.mq5" }
      $srcPath = Join-Path $workDir $fileName
      $logPath = "$srcPath.log"
      [System.IO.File]::WriteAllText($srcPath, $body.sourceCode, [System.Text.Encoding]::UTF8)

      $proc = Start-Process -FilePath $MetaEditorPath -ArgumentList "/compile:`"$srcPath`" /log:`"$logPath`"" -Wait -NoNewWindow -PassThru
      $rawLog = if (Test-Path $logPath) { Get-Content $logPath -Raw } else { "No log produced." }
      $ex5Path = [System.IO.Path]::ChangeExtension($srcPath, ".ex5")
      $success = (Test-Path $ex5Path) -and ($rawLog -match "0 errors")

      $payload = @{
        success = $success
        compilerVersion = "MetaEditor 5"
        rawOutput = $rawLog
        executableName = if ($success) { [System.IO.Path]::GetFileName($ex5Path) } else { $null }
      } | ConvertTo-Json -Depth 4

      $bytes = [System.Text.Encoding]::UTF8.GetBytes($payload)
      $res.ContentType = "application/json"
      $res.StatusCode = 200
      $res.OutputStream.Write($bytes, 0, $bytes.Length)
    } else {
      $res.StatusCode = 404
    }
  } catch {
    $errJson = @{ success = $false; rawOutput = $_.Exception.Message } | ConvertTo-Json
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($errJson)
    $res.ContentType = "application/json"
    $res.StatusCode = 500
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
  } finally {
    $res.Close()
  }
}
