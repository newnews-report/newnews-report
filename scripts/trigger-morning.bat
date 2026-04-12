@echo off
REM Task Scheduler에서 호출됨 — 오전 7시 파이프라인 트리거
REM upload-today.ts 직접 실행 (Docker/Redis 불필요)

set "PROJECT_ROOT=%~dp0.."
set "NODE=C:\Program Files\nodejs\node.exe"
set "TSX=%PROJECT_ROOT%\node_modules\tsx\dist\cli.mjs"

echo [%date% %time%] 오전 슬롯 트리거 시작 >> "%PROJECT_ROOT%\pm2.log"

REM 시스템 안정화 대기 (절전 모드 복귀 후 충분히 대기)
timeout /t 90 /nobreak > nul

REM 영상 1개 생성 및 업로드
"%NODE%" "%TSX%" --env-file="%PROJECT_ROOT%\.env" "%PROJECT_ROOT%\scripts\upload-today.ts" >> "%PROJECT_ROOT%\pm2.log" 2>&1

REM 실패 시 1회 재시도
if %ERRORLEVEL% neq 0 (
    echo [%date% %time%] 오전 트리거 실패, 90초 후 재시도... >> "%PROJECT_ROOT%\pm2.log"
    timeout /t 90 /nobreak > nul
    "%NODE%" "%TSX%" --env-file="%PROJECT_ROOT%\.env" "%PROJECT_ROOT%\scripts\upload-today.ts" >> "%PROJECT_ROOT%\pm2.log" 2>&1
)

echo [%date% %time%] 오전 트리거 완료 >> "%PROJECT_ROOT%\pm2.log"
