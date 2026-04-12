/**
 * PM2 Ecosystem Config
 * 실행: pm2 start ecosystem.config.cjs
 */
const path = require('path');
const fs = require('fs');
const root = __dirname;
const tsx = path.join(root, 'node_modules/tsx/dist/cli.mjs');

// .env 파일을 직접 파싱해서 각 프로세스에 환경변수로 전달 (한글 경로 우회)
function loadEnv() {
    const envPath = path.join(root, '.env');
    const content = fs.readFileSync(envPath, 'utf-8');
    const env = {};
    for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const m = trimmed.match(/^([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/i);
        if (!m) continue;
        let value = m[2];
        if ((value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        env[m[1]] = value;
    }
    return env;
}

const envVars = loadEnv();
const rendererOutDir = path.join(root, 'apps/renderer/out');

const base = {
    interpreter: 'node',
    cwd: root,
    watch: false,
    autorestart: true,
    restart_delay: 5000,
    max_restarts: 20,
    min_uptime: '10s',
    env: { ...envVars, TZ: 'Asia/Seoul', RENDERER_OUT_DIR: rendererOutDir },
    // Windows: 자식 프로세스 콘솔 창 숨기기
    windowsHide: true,
};

module.exports = {
    apps: [
        {
            ...base,
            name: 'nn-orchestrator',
            script: tsx,
            args: 'apps/orchestrator/src/index.ts',
        },
        {
            ...base,
            name: 'nn-collector',
            script: tsx,
            args: 'apps/collector/src/index.ts',
        },
        {
            ...base,
            name: 'nn-nlp',
            script: tsx,
            args: 'apps/nlp/src/index.ts',
        },
        {
            ...base,
            name: 'nn-renderer',
            script: tsx,
            args: 'apps/renderer/src/worker.ts',
            env: { ...envVars, TZ: 'Asia/Seoul', APP_DIR: path.join(root, 'apps/renderer') },
        },
        {
            ...base,
            name: 'nn-merger',
            script: tsx,
            args: 'apps/merger/src/index.ts',
        },
        {
            ...base,
            name: 'nn-publisher',
            script: tsx,
            args: 'apps/publisher/src/index.ts',
        },
    ],
};
