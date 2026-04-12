@echo off
REM Task Scheduler에서 호출됨 — 오후 12시 파이프라인 트리거
REM upload-today.ts 직접 실행 (Docker/Redis 불필요)

set "PROJECT_ROOT=%~dp0.."
set "NODE=C:\Program Files\nodejs\node.exe"
set "TSX=%PROJECT_ROOT%\node_modules\tsx\dist\cli.mjs"

echo [%date% %time%] 오후 12시 슬롯 트리거 시작 >> "%PROJECT_ROOT%\pm2.log"

REM 시스템 안정화 대기
timeout /t 30 /nobreak > nul

REM 영상 1개 생성 및 업로드
"%NODE%" "%TSX%" --env-file="%PROJECT_ROOT%\.env" "%PROJECT_ROOT%\scripts\upload-today.ts" >> "%PROJECT_ROOT%\pm2.log" 2>&1

echo [%date% %time%] 오후 12시 슬롯 트리거 완료 >> "%PROJECT_ROOT%\pm2.log"
