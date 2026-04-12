/**
 * YouTube OAuth2 리프레시 토큰 재발급 (localhost redirect 방식)
 * 실행: node ./node_modules/tsx/dist/cli.mjs --env-file=.env scripts/refresh-youtube-token.ts
 *
 * Google Cloud Console에서 승인된 리디렉션 URI에
 * http://localhost:4321/callback 을 추가한 후 실행하세요.
 */
import { google } from 'googleapis';
import * as http from 'http';
import { URL } from 'url';

const CLIENT_ID = process.env.YOUTUBE_CLIENT_ID!;
const CLIENT_SECRET = process.env.YOUTUBE_CLIENT_SECRET!;
const TARGET_CHANNEL_ID = process.env.YOUTUBE_CHANNEL_ID || 'UC0K921_7ADGPGFOFGdKd8Aw';
const REDIRECT_URI = 'http://localhost:4321/callback';
const PORT = 4321;

if (!CLIENT_ID || !CLIENT_SECRET) {
    console.error('YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET이 .env에 없습니다.');
    process.exit(1);
}

const oauth2Client = new google.auth.OAuth2(CLIENT_ID, CLIENT_SECRET, REDIRECT_URI);

const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: [
        'https://www.googleapis.com/auth/youtube',
        'https://www.googleapis.com/auth/youtube.upload',
        'https://www.googleapis.com/auth/youtube.force-ssl',
    ],
    prompt: 'consent',
});

console.log('\n' + '='.repeat(60));
console.log('  YouTube 토큰 재발급 — 뉴뉴스레포트 채널');
console.log(`  대상 채널 ID: ${TARGET_CHANNEL_ID}`);
console.log('='.repeat(60));
console.log('\n아래 URL을 브라우저에서 여세요:\n');
console.log(authUrl);
console.log('\n구글 계정으로 로그인 후 "허용"을 클릭하면');
console.log('자동으로 채널을 확인합니다...\n');

async function verifyChannel(tokens: any): Promise<boolean> {
    oauth2Client.setCredentials(tokens);
    const yt = google.youtube({ version: 'v3', auth: oauth2Client });

    const res = await yt.channels.list({ part: ['snippet'], mine: true });
    const channels = res.data.items || [];

    console.log('\n' + '='.repeat(60));
    console.log('  인증된 채널 목록:');
    console.log('='.repeat(60));

    let found = false;
    for (const ch of channels) {
        const isTarget = ch.id === TARGET_CHANNEL_ID;
        const mark = isTarget ? '✅' : '  ';
        console.log(`  ${mark} ${ch.snippet?.title} (${ch.id})`);
        if (isTarget) found = true;
    }

    if (!found) {
        console.log(`\n❌ 대상 채널 (${TARGET_CHANNEL_ID}) 이 인증되지 않았습니다.`);
        console.log('\n해결 방법:');
        console.log('1. 브라우저에서 youtube.com → 우상단 프로필 → 계정 전환');
        console.log('2. "뉴뉴스레포트" 채널로 전환 후 YouTube Studio 확인');
        console.log('3. 스크립트를 다시 실행하세요\n');
    }

    return found;
}

const server = http.createServer(async (req, res) => {
    if (!req.url?.startsWith('/callback')) return;

    const params = new URL(req.url, `http://localhost:${PORT}`).searchParams;
    const code = params.get('code');
    const error = params.get('error');

    if (error) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<h2>인증 실패: ' + error + '</h2><p>창을 닫으세요.</p>');
        server.close();
        console.error('인증 실패:', error);
        process.exit(1);
    }

    if (!code) {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<h2>코드 없음</h2>');
        server.close();
        process.exit(1);
    }

    try {
        const { tokens } = await oauth2Client.getToken(code);
        const isCorrectChannel = await verifyChannel(tokens);

        if (isCorrectChannel) {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end('<h2>✅ 올바른 채널로 인증 성공!</h2><p>창을 닫고 터미널을 확인하세요.</p>');

            console.log('\n' + '='.repeat(60));
            console.log('  ✅ 뉴뉴스레포트 채널 인증 성공!');
            console.log('='.repeat(60));
            console.log('\n.env 파일에 아래 값을 업데이트하세요:\n');
            console.log(`YOUTUBE_REFRESH_TOKEN="${tokens.refresh_token}"`);
            console.log('\n' + '='.repeat(60) + '\n');
        } else {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end('<h2>⚠️ 잘못된 채널</h2><p>터미널 안내를 확인하고 채널을 전환 후 다시 실행하세요.</p>');
        }
    } catch (err: any) {
        res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<h2>실패</h2><p>' + err.message + '</p>');
        console.error('오류:', err.message);
    }

    server.close();
    process.exit(0);
});

server.listen(PORT, () => {
    console.log(`로컬 서버 대기 중 (포트 ${PORT})...`);
});
