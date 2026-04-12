# NSSM으로 뉴스 파이프라인 워커 6개를 Windows 서비스로 등록
# 관리자 권한으로 실행되어야 함
$ErrorActionPreference = "Stop"

$nssm = "C:\Users\foryb\AppData\Local\Microsoft\WinGet\Packages\NSSM.NSSM_Microsoft.Winget.Source_8wekyb3d8bbwe\nssm-2.24-101-g897c7ad\win64\nssm.exe"
$node = "C:\Program Files\nodejs\node.exe"
$root = "C:\Users\foryb\OneDrive\문서\GitHub\newnews-report"
$tsx = Join-Path $root "node_modules\tsx\dist\cli.mjs"
$logDir = "C:\Users\foryb\.nn-logs"
$envFile = Join-Path $root ".env"

# 로그 디렉터리 생성
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

# 서비스 정의
$services = @(
    @{ Name = "NN-Orchestrator"; Script = "apps\orchestrator\src\index.ts"; AppDir = "" },
    @{ Name = "NN-Collector";    Script = "apps\collector\src\index.ts";    AppDir = "" },
    @{ Name = "NN-NLP";          Script = "apps\nlp\src\index.ts";          AppDir = "" },
    @{ Name = "NN-Renderer";     Script = "apps\renderer\src\worker.ts";    AppDir = "$root\apps\renderer" },
    @{ Name = "NN-Merger";       Script = "apps\merger\src\index.ts";       AppDir = "" },
    @{ Name = "NN-Publisher";    Script = "apps\publisher\src\index.ts";    AppDir = "" }
)

# 기존 서비스 제거 (재실행 가능하도록)
foreach ($svc in $services) {
    $name = $svc.Name
    if (Get-Service -Name $name -ErrorAction SilentlyContinue) {
        Write-Host "기존 $name 제거 중..."
        & $nssm stop $name 2>$null | Out-Null
        & $nssm remove $name confirm 2>$null | Out-Null
    }
}

# 새 서비스 등록
foreach ($svc in $services) {
    $name = $svc.Name
    $script = Join-Path $root $svc.Script

    Write-Host "▶ $name 등록 중..."

    & $nssm install $name $node $tsx "--env-file=$envFile" $script
    & $nssm set $name AppDirectory $root
    & $nssm set $name AppStdout "$logDir\$name.out.log"
    & $nssm set $name AppStderr "$logDir\$name.err.log"
    & $nssm set $name AppRotateFiles 1
    & $nssm set $name AppRotateOnline 1
    & $nssm set $name AppRotateBytes 10485760  # 10MB
    & $nssm set $name Start SERVICE_AUTO_START
    & $nssm set $name AppRestartDelay 5000
    & $nssm set $name AppExit Default Restart

    # Renderer는 APP_DIR 환경변수 필요
    if ($svc.AppDir -ne "") {
        & $nssm set $name AppEnvironmentExtra "APP_DIR=$($svc.AppDir)" "TZ=Asia/Seoul"
    } else {
        & $nssm set $name AppEnvironmentExtra "TZ=Asia/Seoul"
    }

    # 시작
    & $nssm start $name
    Write-Host "  ✅ $name 시작됨"
}

Write-Host ""
Write-Host "════════════════════════════════════"
Write-Host "  6개 서비스 등록/시작 완료!"
Write-Host "════════════════════════════════════"
Write-Host ""
Write-Host "상태 확인: Get-Service NN-* | Format-Table"
Write-Host "로그: $logDir"
Write-Host ""
Read-Host "Press Enter to exit"
