# Publishes Valvet to the VPS.
#   Client  -> <webroot>/<path>/            (https://<domain>/<path>/)
#   Server  -> Docker stack <stack> on 127.0.0.1:<port>, reached via https://<domain><socketPrefix>/
# Usage:  .\deploy.ps1            (everything)
#              .\deploy.ps1 -ClientOnly
#              .\deploy.ps1 -ServerOnly
param([switch]$ClientOnly, [switch]$ServerOnly)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$cfg = Get-Content -Raw -Encoding UTF8 deploy.json | ConvertFrom-Json
if ($cfg.path -notmatch '^[a-z0-9-]+$') { throw "Invalid folder name in deploy.json: $($cfg.path)" }
$key = $cfg.key -replace '^~', $HOME
$target = "$($cfg.user)@$($cfg.server)"
$sshOpts = @('-i', $key, '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=accept-new')
$doClient = -not $ServerOnly
$doServer = -not $ClientOnly

function Invoke-Native([string]$exe, [string[]]$argv) {
  & $exe @argv
  if ($LASTEXITCODE -ne 0) { throw "$exe failed (code $LASTEXITCODE)" }
}

# 1. Build
if (-not (Test-Path node_modules)) { Invoke-Native 'npm' @('install', '--no-audit', '--no-fund') }
Invoke-Native 'node' @('tools/test-rules.mjs')
Invoke-Native 'node' @('tools/test-levels.mjs')
Invoke-Native 'node' @('tools/test-needed.mjs')
Invoke-Native 'node' @('tools/test-bot.mjs')
Invoke-Native 'node' @('tools/test-bosses.mjs', '3')
Invoke-Native 'node' @('tools/test-both.mjs', '2')
Invoke-Native 'node' @('tools/test-alone.mjs', '10', '40')
Invoke-Native 'node' @('tools/test-net.mjs')
Invoke-Native 'node' @('tools/test-adventure.mjs', '2')
$env:VALVET_SOCKET_PATH = "$($cfg.socketPrefix)/socket.io"
Invoke-Native 'node' @('tools/build.mjs')
$version = (Get-Content dist/VERSION -Raw).Trim()

# 2. Pack
$tmp = Join-Path $env:TEMP "valvet-deploy-$version"
New-Item -ItemType Directory -Force $tmp | Out-Null
$clientTar = Join-Path $tmp 'client.tar.gz'
$serverTar = Join-Path $tmp 'server.tar.gz'
if ($doClient) { Invoke-Native 'tar' @('-czf', $clientTar, '-C', 'dist/client', '.') }
if ($doServer) { Invoke-Native 'tar' @('-czf', $serverTar, '-C', 'dist/server', '.') }

# 3. Remote script (LF line endings so sh can read it)
$dest = "$($cfg.webroot)/$($cfg.path)"
$owner = $cfg.owner
$stack = $cfg.stack
$port = $cfg.port
$prefix = $cfg.socketPrefix
$remote = @"
set -e
umask 022
"@
if ($doClient) {
  $remote += @"

# --- Client: touch only the game's own folder ---
DEST='$dest'
case "`$DEST" in */public_html/$($cfg.path)) ;; *) echo "Wrong target: `$DEST"; exit 1;; esac
mkdir -p "`$DEST"
NEW=`$(mktemp -d)
tar -xzf /tmp/valvet-client.tar.gz -C "`$NEW" --no-same-owner
chown -R ${owner}:${owner} "`$NEW"
find "`$NEW" -type d -exec chmod 755 {} +
find "`$NEW" -type f -exec chmod 644 {} +
# nginx keeps open files in memory for a minute. A new page could then get an old script under the new
# version number, and that copy is stored for good. So: scripts first, then an nginx reload (which empties
# the memory), and last the pages and version.json that tell everyone about the new version.
find "`$DEST" -mindepth 1 ! -path "`$DEST/*.html" ! -path "`$DEST/version.json" -delete
mkdir "`$NEW/.late"
mv "`$NEW"/*.html "`$NEW/version.json" "`$NEW/.late/"
(cd "`$NEW" && tar -cf - --exclude=./.late .) | tar -xpf - -C "`$DEST"
nginx -t && systemctl reload nginx
sleep 3
for f in index.html editor.html version.json; do mv -f "`$NEW/.late/`$f" "`$DEST/`$f"; done
rm -rf "`$NEW"
rm -f /tmp/valvet-client.tar.gz
echo "Client extracted to `$DEST"
"@
}
if ($doServer) {
  $remote += @"

# --- Server: Docker stack (data/ with player levels is kept between deploys) ---
STACK='$stack'
mkdir -p "`$STACK/app" "`$STACK/data"
find "`$STACK/app" -mindepth 1 -delete
tar -xzf /tmp/valvet-server.tar.gz -C "`$STACK/app" --no-same-owner
rm -f /tmp/valvet-server.tar.gz
cat > "`$STACK/compose.yaml" <<'YAML'
services:
  valvet-mp:
    image: node:22-alpine
    restart: unless-stopped
    ports:
      - 127.0.0.1:${port}:${port}
    working_dir: /app
    environment:
      HOST: 0.0.0.0
      PORT: "${port}"
      DATA_DIR: /data
      NODE_ENV: production
    volumes:
      - ./app:/app
      - ./data:/data
    command: sh -c "npm install --omit=dev --no-audit --no-fund && node server/server.js"
YAML
cd "`$STACK" && docker compose up -d --force-recreate
cat > '$($cfg.nginxConf)' <<'NGINX'
# Valvet – multiplayer server (Docker stack valvet-mp on 127.0.0.1:${port})
location ^~ ${prefix}/ {
    proxy_pass http://127.0.0.1:${port}/;
    proxy_http_version 1.1;
    proxy_set_header Upgrade `$http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host `$host;
    proxy_set_header X-Forwarded-For `$proxy_add_x_forwarded_for;
    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
    client_max_body_size 256k;
}
# The pages and the version file must never be stored, or installed apps keep running an old version.
# All other files have the version in their address and can be stored for good.
location = /$($cfg.path)/ { root $($cfg.webroot); index index.html; expires -1; open_file_cache off; }
location = /$($cfg.path)/index.html { root $($cfg.webroot); expires -1; open_file_cache off; }
location = /$($cfg.path)/editor.html { root $($cfg.webroot); expires -1; open_file_cache off; }
location = /$($cfg.path)/version.json { root $($cfg.webroot); expires -1; open_file_cache off; }
location = /$($cfg.path)/manifest.webmanifest { root $($cfg.webroot); expires -1; open_file_cache off; }
NGINX
nginx -t && systemctl reload nginx
for i in `$(seq 1 40); do
  if wget -qO- http://127.0.0.1:${port}/health >/dev/null 2>&1 || curl -fs http://127.0.0.1:${port}/health >/dev/null 2>&1; then echo "Server responding on port ${port}"; break; fi
  sleep 2
done
"@
}
$remoteFile = Join-Path $tmp 'valvet-remote.sh'
[IO.File]::WriteAllText($remoteFile, ($remote -replace "`r`n", "`n"), (New-Object Text.UTF8Encoding $false))

# 4. Upload and run
$files = @($remoteFile)
if ($doClient) { Copy-Item $clientTar (Join-Path $tmp 'valvet-client.tar.gz'); $files += (Join-Path $tmp 'valvet-client.tar.gz') }
if ($doServer) { Copy-Item $serverTar (Join-Path $tmp 'valvet-server.tar.gz'); $files += (Join-Path $tmp 'valvet-server.tar.gz') }
Invoke-Native 'scp' ($sshOpts + $files + @("${target}:/tmp/"))
Invoke-Native 'ssh' ($sshOpts + @($target, 'sh /tmp/valvet-remote.sh; rc=$?; rm -f /tmp/valvet-remote.sh; exit $rc'))
Remove-Item -Recurse -Force $tmp

Write-Host ""
Write-Host "Published version $version"
Write-Host "  Game:    https://$($cfg.domain)/$($cfg.path)/"
Write-Host "  Server:  https://$($cfg.domain)$($cfg.socketPrefix)/health"
