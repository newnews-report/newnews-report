/**
 * BGM 샘플 5종 다운로드 (Kevin MacLeod - CC Attribution 4.0)
 * 실행: node ../node_modules/tsx/dist/cli.mjs --env-file=../.env generate-bgm-samples.ts
 */
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '..', 'apps/renderer/out');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

// Kevin MacLeod (incompetech.com) CC Attribution 4.0 라이선스
// 다운로드 URL: https://incompetech.com/music/royalty-free/mp3-royaltyfree/[filename]
const BGM_OPTIONS = [
    {
        id: 1,
        label: '모던 뉴스 - 경쾌하고 전문적 (Realizer, BPM 125)',
        filename: 'Realizer.mp3',
        description: 'Bright, Driving, Grooving - 빠르고 활기찬 뉴스 인트로 스타일',
    },
    {
        id: 2,
        label: '코퍼레이트 루프 - 안정감 있는 배경 (Loopster, BPM 108)',
        filename: 'Loopster.mp3',
        description: 'Bright, Grooving, Driving - 중간 템포의 배경음 루프',
    },
    {
        id: 3,
        label: '스무스 앰비언트 - 차분한 뉴스 배경 (Screen Saver, BPM 120)',
        filename: 'Screen Saver.mp3',
        description: 'Calm, Grooving, Relaxed - 부드럽고 현대적인 배경음',
    },
    {
        id: 4,
        label: '나이트 재즈 - 세련된 편안함 (Night in Venice, BPM 114)',
        filename: 'Night in Venice.mp3',
        description: 'Calm, Grooving, Relaxed - 재즈 느낌의 고급스러운 배경',
    },
    {
        id: 5,
        label: '업비트 포지티브 - 밝은 뉴스 분위기 (Wholesome, BPM 128)',
        filename: 'Wholesome.mp3',
        description: 'Calm, Grooving, Relaxed - 밝고 긍정적인 느낌',
    },
];

const BASE_URL = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/';

async function downloadBGM(bgm: typeof BGM_OPTIONS[0]) {
    const outPath = path.resolve(outDir, `bgm_sample_${bgm.id}.mp3`);

    if (fs.existsSync(outPath)) {
        console.log(`[${bgm.id}/5] 이미 존재함, 건너뜀: ${bgm.label}`);
        return;
    }

    console.log(`\n[${bgm.id}/5] 다운로드 중: ${bgm.label}`);
    const url = BASE_URL + encodeURIComponent(bgm.filename);

    const res = await axios.get(url, { responseType: 'arraybuffer', timeout: 60000 });
    fs.writeFileSync(outPath, Buffer.from(res.data));
    const sizeMB = (res.data.byteLength / 1024 / 1024).toFixed(1);
    console.log(`  → 저장됨 (${sizeMB}MB): ${outPath}`);
}

console.log('=== BGM 샘플 다운로드 시작 ===');
console.log('출처: Kevin MacLeod (incompetech.com) - CC Attribution 4.0\n');

for (const bgm of BGM_OPTIONS) {
    await downloadBGM(bgm);
}

console.log('\n=== 완료 ===');
console.log('파일 위치: apps/renderer/out/bgm_sample_1~5.mp3');
console.log('\n각 샘플 설명:');
BGM_OPTIONS.forEach(b => console.log(`  ${b.id}. ${b.label}\n     ${b.description}`));
