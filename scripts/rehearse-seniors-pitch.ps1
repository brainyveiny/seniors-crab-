param(
  [switch]$Show,
  [switch]$RestoreDrill,
  [switch]$ProfileRoster,
  [string]$PostgresBin = "$env:ProgramFiles\PostgreSQL\16\bin",
  [string]$Chrome = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
)
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot
$work = New-Item -ItemType Directory (Join-Path ([IO.Path]::GetTempPath()) ("seniors-pitch-" + [guid]::NewGuid()))
$app = New-Item -ItemType Directory (Join-Path $work app)
function Get-FreePort {
  $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
  $listener.Start()
  try { return $listener.LocalEndpoint.Port } finally { $listener.Stop() }
}
function Confirm-Step($name) {
  if ($LASTEXITCODE -ne 0) { throw "$name failed. Local logs are in $work." }
}
$pg = $null
$web = $null
Push-Location $repo
try {
  if (!(Test-Path "$PostgresBin\postgres.exe") -or !(Test-Path $Chrome) -or !(Test-Path node_modules/typescript)) {
    throw 'Install the project dependencies, PostgreSQL and Chrome before running the rehearsal.'
  }
  # Only copy build inputs. The checkout's environment files and browser state stay outside this app.
  foreach ($item in 'src','scripts','public','prisma','package.json','pnpm-lock.yaml','next.config.ts','next-env.d.ts','postcss.config.mjs','tsconfig.json','prisma.config.ts','Design_Only_Starter.html') {
    if (Test-Path -LiteralPath $item) { Copy-Item -LiteralPath $item -Destination $app -Recurse }
  }
  New-Item -ItemType Junction (Join-Path $app node_modules) -Target (Resolve-Path node_modules) | Out-Null
  Set-Location $app
  $password = [guid]::NewGuid().ToString('N')
  $password | Set-Content "$work\init-password"
  & "$PostgresBin\initdb.exe" -D "$work\data" -A scram-sha-256 -U pitch --encoding=UTF8 --locale=C "--pwfile=$work\init-password" *> "$work\init.log"
  Confirm-Step 'PostgreSQL initialization'
  Remove-Item -LiteralPath "$work\init-password"
  $dbPort = Get-FreePort
  $pg = Start-Process "$PostgresBin\postgres.exe" -ArgumentList "-D `"$work\data`" -h 127.0.0.1 -p $dbPort" -WindowStyle Hidden -PassThru -RedirectStandardOutput "$work\db-out.log" -RedirectStandardError "$work\db.log"
  $env:DATABASE_URL = "postgresql://pitch:${password}@127.0.0.1:$dbPort/postgres"
  $env:DIRECT_URL = $env:DATABASE_URL
  # This rehearsal must never use live provider credentials inherited from a shell.
  foreach ($name in 'R2_ACCOUNT_ID','FIREBASE_PROJECT_ID','RESEND_API_KEY','MSG91_AUTH_KEY','GEMINI_API_KEY','OPENAI_API_KEY') {
    [Environment]::SetEnvironmentVariable($name, $null, 'Process')
  }
  $env:SENIORS_ISOLATED_TEST_DB = '1'
  $env:AUTH_SECRET = [guid]::NewGuid().ToString('N')
  $env:NEXT_TELEMETRY_DISABLED = '1'
  $env:SUPER_ADMIN_EMAIL = 'pitch-fixture@example.test'
  $env:SUPER_ADMIN_PASSWORD = [guid]::NewGuid().ToString('N')
  $env:PITCH_CHROME = $Chrome
  $env:PITCH_PROFILE_ROSTER = if ($ProfileRoster) { '1' } else { '0' }
  $env:PITCH_SHOW = if ($Show) { '1' } else { '0' }
  $env:PITCH_PLAYWRIGHT = "$work\browser\node_modules\playwright-core"
  for ($i=0; $i -lt 30; $i++) {
    & "$PostgresBin\pg_isready.exe" -h 127.0.0.1 -p $dbPort -U pitch *> $null
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Seconds 1
  }
  node node_modules/prisma/build/index.js migrate deploy *> "$work\schema.log"
  Confirm-Step 'Disposable database migrations'
  npm.cmd install --prefix "$work\browser" --no-audit --no-fund --ignore-scripts playwright-core@1.65.2 *> "$work\browser-install.log"
  Confirm-Step 'Browser driver installation'
  node scripts/seed-seniors-rehearsal-admin.mjs
  Confirm-Step 'Synthetic administrator setup'
  npm.cmd run build *> "$work\build.log"
  Confirm-Step 'Production build'
  $webPort = Get-FreePort
  $env:BASE_URL = "http://127.0.0.1:$webPort"
  $web = Start-Process (Get-Command node.exe).Source -ArgumentList "node_modules/next/dist/bin/next start -H 127.0.0.1 -p $webPort" -WindowStyle Hidden -PassThru -RedirectStandardOutput "$work\server.log" -RedirectStandardError "$work\server-error.log"
  $ready = $false
  for ($i=0; $i -lt 30; $i++) {
    try { $ready = (Invoke-RestMethod "$env:BASE_URL/api/health" -TimeoutSec 2).status -eq 'ok' } catch {}
    if ($ready) { break }
    Start-Sleep -Seconds 1
  }
  if (!$ready) { throw 'Rehearsal web server did not start.' }
  node scripts/test-seniors-e2e-production.mjs --pitch
  Confirm-Step 'Pitch rehearsal'
  if ($RestoreDrill) {
    $archive = Join-Path $work 'synthetic-seniors.dump'
    $oldPassword = $env:PGPASSWORD
    try {
      $env:PGPASSWORD = $password
      $connect = @('-h','127.0.0.1','-p',[string]$dbPort,'-U','pitch')
      & "$PostgresBin\pg_dump.exe" @connect -Fc -f $archive postgres
      Confirm-Step 'Synthetic backup'
      & "$PostgresBin\createdb.exe" @connect pitch_restore
      Confirm-Step 'Create disposable restore target'
      & "$PostgresBin\pg_restore.exe" @connect --exit-on-error -d pitch_restore $archive
      Confirm-Step 'Synthetic restore'
      $query = 'SELECT (SELECT count(*) FROM "Tenant"), (SELECT count(*) FROM "SeniorsAssignmentSubmission" WHERE status=''graded''), (SELECT count(*) FROM "SeniorsMediaFile" WHERE "fileName" LIKE ''private-student:%'' AND "sizeBytes" > 0);'
      $before = (& "$PostgresBin\psql.exe" @connect -X -At -d postgres -c $query)
      Confirm-Step 'Read synthetic source counts'
      $after = (& "$PostgresBin\psql.exe" @connect -X -At -d pitch_restore -c $query)
      Confirm-Step 'Read synthetic restored counts'
      if ($before -ne $after -or $after -notmatch '^[1-9][0-9]*\|[1-9][0-9]*\|[1-9][0-9]*$') {
        throw 'Synthetic backup restore did not preserve expected records.'
      }
      Write-Output 'Backup restore preserved the synthetic school, graded work and private media.'
    } finally {
      $env:PGPASSWORD = $oldPassword
      if (Test-Path -LiteralPath $archive) { Remove-Item -LiteralPath $archive }
    }
  }
} finally {
  if ($web -and !$web.HasExited) { $web.Kill(); $web.WaitForExit() }
  if ($pg -and !$pg.HasExited) { & "$PostgresBin\pg_ctl.exe" -D "$work\data" -w -m fast stop *> $null }
  Pop-Location
}
