@echo off
echo ============================================================
echo  인프라 중지 (PostgreSQL + Redis)
echo ============================================================
docker compose down
echo.
echo 인프라 중지 완료.
pause
