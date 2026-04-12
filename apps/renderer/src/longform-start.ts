/**
 * 롱폼 렌더링용 진입점 — 에셋 서버 + longform-render 워커 동시 실행
 */
import express from 'express';
import path from 'path';
import fs from 'fs';

const appDir = path.resolve(process.env.APP_DIR || '.');
const outDir = path.resolve(appDir, 'out');
const publicDir = path.resolve(appDir, 'public');

// public 에셋(logo, bgm)을 out 디렉토리로 복사
for (const f of ['logo.png', 'bgm.mp3', 'bgm_calm.mp3', 'bgm_tense.mp3']) {
    const src = path.join(publicDir, f);
    const dst = path.join(outDir, f);
    if (fs.existsSync(src) && !fs.existsSync(dst)) {
        fs.copyFileSync(src, dst);
    }
}

// 에셋 서버
const app = express();
app.use(express.static(outDir));
app.listen(4000, () => {
    console.log('🌐 에셋 서버: http://localhost:4000 (out/ 디렉토리)');
});

// 롱폼 워커
import './longform-worker.js';
