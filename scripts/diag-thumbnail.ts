import { google } from 'googleapis';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../apps/renderer/out');
const ffmpegBin = process.env.FFMPEG_PATH || 'ffmpeg';

const oauth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
oauth.setCredentials({ refresh_token: process.env.YOUTUBE_REFRESH_TOKEN });

// ── 1. 토큰 스코프 확인 ───────────────────────────────────────────────────────
console.log('=== 1. 액세스 토큰 스코프 확인 ===');
const { token: accessToken } = await oauth.getAccessToken();
const tokenInfo = await axios.get(`https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${accessToken}`);
console.log('granted scopes:', tokenInfo.data.scope);
const hasYoutubeScope = (tokenInfo.data.scope as string).includes('https://www.googleapis.com/auth/youtube ') ||
    (tokenInfo.data.scope as string).endsWith('https://www.googleapis.com/auth/youtube');
console.log(`youtube scope 포함 여부: ${hasYoutubeScope ? '✅' : '❌ 없음 → 토큰 재발급 필요'}`);

// ── 2. 채널 자체 확인 ─────────────────────────────────────────────────────────
console.log('\n=== 2. 채널 기능 확인 ===');
const yt = google.youtube({ version: 'v3', auth: oauth });
const chanRes = await yt.channels.list({ part: ['status', 'snippet'], mine: true });
const chan = chanRes.data.items?.[0];
console.log(`채널: ${chan?.snippet?.title} (${chan?.id})`);
console.log(`채널 상태:`, JSON.stringify(chan?.status));

// ── 3. Raw REST API로 썸네일 업로드 시도 ──────────────────────────────────────
console.log('\n=== 3. Raw API로 썸네일 업로드 시도 ===');
const videoId = '3vi8v6Q51Ss';
const videoPath = path.join(outDir, 'today_1773219813525_1.mp4');
const thumbPath = path.join(outDir, 'diag_thumb.jpg');

// 프레임 추출
execSync(
    `"${ffmpegBin}" -y -ss 00:00:01 -i "${videoPath}" -vframes 1 -vf "crop=iw:iw*9/16:0:(ih-iw*9/16)/2,scale=1280:720" -q:v 2 "${thumbPath}"`,
    { stdio: 'pipe' }
);
const imgBuffer = fs.readFileSync(thumbPath);
fs.unlinkSync(thumbPath);
console.log(`이미지 크기: ${(imgBuffer.length / 1024).toFixed(0)}KB`);

try {
    const rawRes = await axios.post(
        `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${videoId}&uploadType=media`,
        imgBuffer,
        {
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'image/jpeg',
                'Content-Length': imgBuffer.length,
            },
            maxBodyLength: Infinity,
        }
    );
    console.log(`✅ Raw API status: ${rawRes.status}`);
    console.log('응답:', JSON.stringify(rawRes.data).slice(0, 200));
} catch (e: any) {
    console.error(`❌ Raw API 실패: ${e.response?.status} ${e.message}`);
    console.error('에러 상세:', JSON.stringify(e.response?.data).slice(0, 400));
}
