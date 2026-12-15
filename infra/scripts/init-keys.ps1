# LiveSplit — Initialize persistent data directories and CKB testnet keys (Windows PowerShell)
$ErrorActionPreference = "Stop"

$InfraDir = Split-Path -Parent $PSScriptRoot
$DataRoot = Join-Path $InfraDir "fiber-data"

$Nodes = @(
    "fnn-host",
    "fnn-pool-1",
    "fnn-pool-2",
    "fnn-pool-3",
    "fnn-pool-4",
    "fnn-pool-5"
)

Write-Host "=== LiveSplit Fiber Testnet Key Initialization ===" -ForegroundColor Cyan
Write-Host "Data root: $DataRoot`n"

foreach ($node in $Nodes) {
    $keyDir = Join-Path (Join-Path $DataRoot $node) "ckb"
    $keyFile = Join-Path $keyDir "key"

    if (-not (Test-Path $keyDir)) {
        New-Item -ItemType Directory -Path $keyDir -Force | Out-Null
    }

    if (Test-Path $keyFile) {
        Write-Host "[SKIP] $node`: key already exists at $keyFile" -ForegroundColor Yellow
    } else {
        $bytes = New-Object byte[] 32
        $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
        $rng.GetBytes($bytes)
        $rng.Dispose()
        $hexKey = -join ($bytes | ForEach-Object { $_.ToString("x2") })
        [System.IO.File]::WriteAllText($keyFile, "$hexKey`n", [System.Text.UTF8Encoding]::new($false))
        Write-Host "[CREATED] $node`: generated new CKB testnet private key at $keyFile" -ForegroundColor Green
    }
}

Write-Host "`nNext Steps (Phase 3):" -ForegroundColor Cyan
Write-Host "1. Copy .env.example -> .env and set FIBER_SECRET_KEY_PASSWORD."
Write-Host "2. Start the 6-node cluster:"
Write-Host "   docker compose --env-file .env -f infra/docker-compose.yml up -d"
Write-Host "3. Fund all 6 node addresses from https://faucet.nervos.org/."
Write-Host "4. Run infra/scripts/open-channels.ts to open CKB testnet channels to fnn-host."
