@echo off
chcp 65001 >nul
echo ============================================================
echo  뉴스 파이프라인 - 전체 서비스 시작
echo  스케줄: 매일 07:00 / 19:00 (2편/일)
echo ============================================================
echo.
echo 먼저 start-infra.bat을 실행해 DB/Redis를 시작하세요!
echo.
pause

cd /d "%~dp0"

echo [1/6] Orchestrator 시작 (포트 3000)...
start "Orchestrator" cmd /k "cd /d "%~dp0apps\orchestrator" && npm run dev"

timeout /t 3 /nobreak >nul

echo [2/6] Collector 시작...
start "Collector" cmd /k "cd /d "%~dp0apps\collector" && npm run dev"

timeout /t 2 /nobreak >nul

echo [3/6] NLP 시작...
start "NLP" cmd /k "cd /d "%~dp0apps\nlp" && npm run dev"

timeout /t 2 /nobreak >nul

echo [4/6] Renderer 시작 (포트 4000)...
start "Renderer" cmd /k "cd /d "%~dp0apps\renderer" && npm run worker"

timeout /t 2 /nobreak >nul

echo [5/6] Merger 시작...
start "Merger" cmd /k "cd /d "%~dp0apps\merger" && npm run dev"

timeout /t 2 /nobreak >nul

echo [6/6] Publisher 시작...
start "Publisher" cmd /k "cd /d "%~dp0apps\publisher" && npm run dev"

echo.
echo ============================================================
echo  모든 서비스 시작 완료!
echo.
echo  스케줄: 매일 07:00 / 19:00 KST (2편/일)
echo  BullMQ 대시보드: http://localhost:3000/admin/queues
echo  Renderer 에셋서버: http://localhost:4000
echo ============================================================
pause
