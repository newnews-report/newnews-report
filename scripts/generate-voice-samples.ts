/**
 * 목소리 샘플 5종 생성
 * 실행: node ../node_modules/tsx/dist/cli.mjs --env-file=../.env generate-voice-samples.ts
 */
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '..', 'apps/renderer/out');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

const SAMPLE_TEXT = `안녕하세요, 여러분. 오늘의 주요 뉴스를 전해드리겠습니다. 정부가 새로운 경제 정책을 발표했습니다. 전문가들은 이번 정책이 물가 안정에 긍정적인 영향을 미칠 것으로 전망하고 있습니다. 자세한 내용은 지금 바로 알아보겠습니다.`;

const VOICES = [
    {
        id: 1,
        label: '여성 A - 현재 목소리 (Neural2-A, 속도 1.05)',
        name: 'ko-KR-Neural2-A',
        speakingRate: 1.05,
        pitch: 0,
    },
    {
        id: 2,
        label: '남성 B - 자연스러운 남성 (Neural2-B, 속도 1.0)',
        name: 'ko-KR-Neural2-B',
        speakingRate: 1.0,
        pitch: 0,
    },
    {
        id: 3,
        label: '여성 C - 또렷한 여성 (Neural2-C, 속도 1.05, 음높이 +2)',
        name: 'ko-KR-Neural2-C',
        speakingRate: 1.05,
        pitch: 2,
    },
    {
        id: 4,
        label: '남성 - 중후한 남성 (Wavenet-D, 속도 1.0, 음높이 -2)',
        name: 'ko-KR-Wavenet-D',
        speakingRate: 1.0,
        pitch: -2,
    },
    {
        id: 5,
        label: '여성 - 차분한 내레이터 (Wavenet-A, 속도 0.92)',
        name: 'ko-KR-Wavenet-A',
        speakingRate: 0.92,
        pitch: 0,
    },
];

async function generateSample(voice: typeof VOICES[0]) {
    const outPath = path.resolve(outDir, `voice_sample_${voice.id}.mp3`);
    console.log(`\n[${voice.id}/5] ${voice.label}`);

    const res = await axios.post(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${process.env.GOOGLE_API_KEY}`,
        {
            input: { text: SAMPLE_TEXT },
            voice: { languageCode: 'ko-KR', name: voice.name },
            audioConfig: {
                audioEncoding: 'MP3',
                speakingRate: voice.speakingRate,
                pitch: voice.pitch,
            },
        }
    );

    fs.writeFileSync(outPath, Buffer.from(res.data.audioContent, 'base64'));
    console.log(`  → 저장됨: ${outPath}`);
    return outPath;
}

console.log('=== 목소리 샘플 생성 시작 ===');
console.log(`샘플 텍스트: "${SAMPLE_TEXT}"\n`);

// 이미 생성된 샘플은 건너뜀
for (const voice of VOICES) {
    const outPath = path.resolve(outDir, `voice_sample_${voice.id}.mp3`);
    if (fs.existsSync(outPath)) {
        console.log(`[${voice.id}/5] 이미 존재함, 건너뜀: ${voice.label}`);
        continue;
    }
    await generateSample(voice);
}

console.log('\n=== 완료 ===');
console.log('파일 위치: apps/renderer/out/voice_sample_1~5.mp3');
console.log('\n각 샘플 설명:');
VOICES.forEach(v => console.log(`  ${v.id}. ${v.label}`));
