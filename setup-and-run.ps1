# setup-and-run.ps1
# Run this ONE script to set up the database and start the app.
# It handles: .env fix, db:push, db:generate, reseed, cache clear, dev server start.
#
# Usage: Right-click → Run with PowerShell
#   OR:   In PowerShell: ./setup-and-run.ps1

$ErrorActionPreference = "Continue"
$projectDir = $PSScriptRoot
Set-Location $projectDir

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Blockbuster Map — Setup & Run" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Step 1: Fix .env file
Write-Host "[1/6] Checking .env file..." -ForegroundColor Yellow
$envContent = Get-Content ".env" -ErrorAction SilentlyContinue
if ($envContent -match "libsql://") {
    Write-Host "  .env has Turso URL — switching to local SQLite for dev..." -ForegroundColor Yellow
    "DATABASE_URL=file:./db/custom.db" | Set-Content ".env"
    Write-Host "  Fixed." -ForegroundColor Green
} elseif (-not $envContent) {
    Write-Host "  .env missing — creating it..." -ForegroundColor Yellow
    "DATABASE_URL=file:./db/custom.db" | Set-Content ".env"
    Write-Host "  Created." -ForegroundColor Green
} else {
    Write-Host "  .env looks OK." -ForegroundColor Green
}

# Step 2: db:push (add tags column + any other schema changes)
Write-Host ""
Write-Host "[2/6] Pushing database schema..." -ForegroundColor Yellow
bun run db:push 2>&1 | Select-String -NotMatch "^prisma:query" | ForEach-Object { Write-Host "  $_" }
if ($LASTEXITCODE -ne 0) {
    Write-Host "  db:push failed. Trying direct SQL approach..." -ForegroundColor Yellow
    # Fallback: add the tags column directly via bun
    bun -e "
const { createClient } = require('@libsql/client');
const c = createClient({ url: process.env.DATABASE_URL });
c.execute('ALTER TABLE Store ADD COLUMN tags TEXT NOT NULL DEFAULT ''[]''').then(() => console.log('  tags column added')).catch(e => console.log('  tags column may already exist:', e.message));
" 2>&1 | ForEach-Object { Write-Host "  $_" }
}

# Step 3: db:generate
Write-Host ""
Write-Host "[3/6] Generating Prisma client..." -ForegroundColor Yellow
bun run db:generate 2>&1 | Select-String -NotMatch "^prisma:query" | ForEach-Object { Write-Host "  $_" }

# Step 4: Re-seed database with corrected data
Write-Host ""
Write-Host "[4/6] Loading store data into database..." -ForegroundColor Yellow
bun scripts/clean-reseed.ts 2>&1 | Select-String -NotMatch "^prisma:query" | ForEach-Object { Write-Host "  $_" }

# Step 5: Clear build cache
Write-Host ""
Write-Host "[5/6] Clearing build cache..." -ForegroundColor Yellow
if (Test-Path ".next") {
    Remove-Item -Recurse -Force ".next"
    Write-Host "  Cache cleared." -ForegroundColor Green
} else {
    Write-Host "  No cache to clear." -ForegroundColor Green
}

# Step 6: Start dev server
Write-Host ""
Write-Host "[6/6] Starting dev server..." -ForegroundColor Yellow
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Server starting on http://localhost:3000" -ForegroundColor Cyan
Write-Host "  Press Ctrl+C to stop" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
bun run dev
