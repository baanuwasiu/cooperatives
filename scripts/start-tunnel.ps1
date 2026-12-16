param(
    [int]$Port = 8000
)

# Starts a free Cloudflare Quick Tunnel to the local Django server.
#
# cloudflared is installed by winget under "Program Files (x86)" on many
# machines, and winget does not always add that directory to PATH. Resolve the
# binary from PATH first, then from the common install locations.

$candidates = @(
    (Get-Command cloudflared -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -ErrorAction SilentlyContinue),
    'C:\Program Files (x86)\cloudflared\cloudflared.exe',
    'C:\Program Files\cloudflared\cloudflared.exe',
    "$env:LOCALAPPDATA\Microsoft\WinGet\Links\cloudflared.exe",
    "$env:USERPROFILE\scoop\shims\cloudflared.exe"
) | Where-Object { $_ -and (Test-Path -LiteralPath $_) }

$Cloudflared = $candidates | Select-Object -First 1

if (-not $Cloudflared) {
    Write-Host "cloudflared was not found."
    Write-Host "Install it with:"
    Write-Host "  winget install --id Cloudflare.cloudflared"
    Write-Host "Then open a new terminal, or pass the full path by editing this script."
    exit 1
}

Write-Host "Using $Cloudflared"
Write-Host "Starting Cloudflare Quick Tunnel to http://localhost:$Port ..."
Write-Host ""
Write-Host "Copy the https://<random>.trycloudflare.com URL into Vercel as:"
Write-Host "  VITE_API_BASE_URL=https://<random>.trycloudflare.com/api"
Write-Host ""
Write-Host "Then redeploy Vercel. Keep this window open."
Write-Host ""

& $Cloudflared tunnel --no-autoupdate --url "http://localhost:$Port"
