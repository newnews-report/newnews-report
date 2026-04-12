@echo off
echo ============================================================
echo  파이프라인 수동 트리거
echo ============================================================
echo.
echo 어떤 파이프라인을 실행할까요?
echo.
echo [1] 전체 파이프라인 (최신 네이버 뉴스)
echo [2] 핫토픽 5개 영상
echo [3] 세계 뉴스
echo [4] 정치 뉴스
echo.
set /p choice="선택 (1-4): "

if "%choice%"=="1" (
    echo 전체 파이프라인 실행 중...
    cd /d "%~dp0"
    call npx tsx --env-file=.env scripts/trigger-naver-latest.ts
) else if "%choice%"=="2" (
    echo 핫토픽 파이프라인 실행 중...
    cd /d "%~dp0"
    call npx tsx --env-file=.env scripts/trigger-hottopic-5.ts
) else if "%choice%"=="3" (
    echo 세계 뉴스 파이프라인 실행 중...
    cd /d "%~dp0"
    call npx tsx --env-file=.env scripts/trigger-worldnews.ts
) else if "%choice%"=="4" (
    echo 정치 뉴스 파이프라인 실행 중...
    cd /d "%~dp0"
    call npx tsx --env-file=.env scripts/trigger-politics.ts
) else (
    echo 잘못된 선택입니다.
)

pause
