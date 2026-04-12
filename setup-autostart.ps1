#Requires -RunAsAdministrator
<#
.SYNOPSIS
    NewNews Task Scheduler 자동 업로드 등록 (최초 1회 실행, 관리자 권한 필요)

.DESCRIPTION
    매일 오전 7시 / 오후 12시 / 오후 6시 / 밤 10시에 upload-today.ts를 실행하는
    Windows Task Scheduler 작업을 등록합니다. (회당 영상 1편)
    Docker, Redis, PM2 없이 standalone으로 동작합니다.
#>

$ErrorActionPreference = "Stop"
$ProjectRoot = $PSScriptRoot
$Morning1Script = Join-Path $ProjectRoot "scripts\trigger-morning.bat"
$Morning2Script = Join-Path $ProjectRoot "scripts\trigger-morning-2.bat"
$Evening1Script = Join-Path $ProjectRoot "scripts\trigger-evening.bat"
$Evening2Script = Join-Path $ProjectRoot "scripts\trigger-evening-2.bat"

Write-Host ""
Write-Host "======================================" -ForegroundColor Cyan
Write-Host "  NewNews 자동 업로드 스케줄 등록" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""

$taskSettings = New-ScheduledTaskSettingsSet `
    -WakeToRun `
    -StartWhenAvailable `
    -ExecutionTimeLimit (New-TimeSpan -Hours 1) `
    -MultipleInstances IgnoreNew

# ── 오전 7시 ─────────────────────────────────────────────────────────────────
Write-Host "[1/4] 오전 7시 작업 등록 중..." -ForegroundColor Yellow

$trigger1 = New-ScheduledTaskTrigger -Daily -At "07:00"
$action1  = New-ScheduledTaskAction -Execute "cmd.exe" `
    -Argument "/c `"$Morning1Script`""

Register-ScheduledTask `
    -TaskName   "NewNews-Morning1" `
    -TaskPath   "\NewNews\" `
    -Trigger    $trigger1 `
    -Action     $action1 `
    -Settings   $taskSettings `
    -RunLevel   Highest `
    -Force | Out-Null

Write-Host "  ✅ 오전 7시 작업 등록 완료" -ForegroundColor Green

# ── 오후 12시 ────────────────────────────────────────────────────────────────
Write-Host "[2/4] 오후 12시 작업 등록 중..." -ForegroundColor Yellow

$trigger2 = New-ScheduledTaskTrigger -Daily -At "12:00"
$action2  = New-ScheduledTaskAction -Execute "cmd.exe" `
    -Argument "/c `"$Morning2Script`""

Register-ScheduledTask `
    -TaskName   "NewNews-Morning2" `
    -TaskPath   "\NewNews\" `
    -Trigger    $trigger2 `
    -Action     $action2 `
    -Settings   $taskSettings `
    -RunLevel   Highest `
    -Force | Out-Null

Write-Host "  ✅ 오후 12시 작업 등록 완료" -ForegroundColor Green

# ── 오후 6시 ─────────────────────────────────────────────────────────────────
Write-Host "[3/4] 오후 6시 작업 등록 중..." -ForegroundColor Yellow

$trigger3 = New-ScheduledTaskTrigger -Daily -At "18:00"
$action3  = New-ScheduledTaskAction -Execute "cmd.exe" `
    -Argument "/c `"$Evening1Script`""

Register-ScheduledTask `
    -TaskName   "NewNews-Evening1" `
    -TaskPath   "\NewNews\" `
    -Trigger    $trigger3 `
    -Action     $action3 `
    -Settings   $taskSettings `
    -RunLevel   Highest `
    -Force | Out-Null

Write-Host "  ✅ 오후 6시 작업 등록 완료" -ForegroundColor Green

# ── 밤 10시 ──────────────────────────────────────────────────────────────────
Write-Host "[4/4] 밤 10시 작업 등록 중..." -ForegroundColor Yellow

$trigger4 = New-ScheduledTaskTrigger -Daily -At "22:00"
$action4  = New-ScheduledTaskAction -Execute "cmd.exe" `
    -Argument "/c `"$Evening2Script`""

Register-ScheduledTask `
    -TaskName   "NewNews-Evening2" `
    -TaskPath   "\NewNews\" `
    -Trigger    $trigger4 `
    -Action     $action4 `
    -Settings   $taskSettings `
    -RunLevel   Highest `
    -Force | Out-Null

Write-Host "  ✅ 밤 10시 작업 등록 완료" -ForegroundColor Green

# ── 완료 ─────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "======================================" -ForegroundColor Cyan
Write-Host "  ✅ 설정 완료!" -ForegroundColor Green
Write-Host "======================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "  📋 등록된 작업:" -ForegroundColor White
Write-Host "     • 매일 07:00 KST — 뉴스 1편 자동 업로드 (sleep wake)" -ForegroundColor Gray
Write-Host "     • 매일 12:00 KST — 뉴스 1편 자동 업로드 (sleep wake)" -ForegroundColor Gray
Write-Host "     • 매일 18:00 KST — 뉴스 1편 자동 업로드 (sleep wake)" -ForegroundColor Gray
Write-Host "     • 매일 22:00 KST — 뉴스 1편 자동 업로드 (sleep wake)" -ForegroundColor Gray
Write-Host ""
Write-Host "  🔧 Task Scheduler 확인:" -ForegroundColor White
Write-Host "     작업 스케줄러 → \NewNews\ 폴더" -ForegroundColor Gray
Write-Host ""
Write-Host "  📝 로그 위치:" -ForegroundColor White
Write-Host "     $ProjectRoot\pm2.log" -ForegroundColor Gray
Write-Host ""
