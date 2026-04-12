@echo off
echo ============================================================
echo  뉴스 파이프라인 - 인프라 시작 (PostgreSQL + Redis)
echo ============================================================
echo.
echo Docker Desktop이 실행 중인지 확인하세요.
echo.

docker compose up -d postgres redis
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [오류] Docker 서비스 시작 실패!
    echo Docker Desktop이 설치되고 실행 중인지 확인하세요.
    echo 설치: https://www.docker.com/products/docker-desktop/
    pause
    exit /b 1
)

echo.
echo [대기] PostgreSQL 초기화 대기 중 (5초)...
timeout /t 5 /nobreak >nul

echo.
echo [DB 마이그레이션] Prisma 스키마 적용 중...
cd packages\db
call npx prisma db push --skip-generate
cd ..\..

echo.
echo ============================================================
echo  인프라 시작 완료!
echo  PostgreSQL: localhost:5432
echo  Redis:      localhost:6379
echo ============================================================
pause
