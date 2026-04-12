@echo off
REM PM2를 완전히 백그라운드로 시작하는 launcher
REM wscript invisible.vbs로 호출되어 CMD 창 없이 실행됨
chcp 65001 >nul
cd /d "C:\Users\foryb\OneDrive\문서\GitHub\newnews-report"
call npx pm2 start ecosystem.config.cjs >> "C:\Users\foryb\.pm2\start.log" 2>&1
call npx pm2 save --force >> "C:\Users\foryb\.pm2\start.log" 2>&1
