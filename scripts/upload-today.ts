/**
 * 오늘의 핫 뉴스 2편 즉시 제작 & 유튜브 업로드 (DB/Redis 불필요)
 * 실행: node ../node_modules/tsx/dist/cli.mjs --env-file=../.env upload-today.ts
 */
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { getAudioDurationInSeconds } from 'get-audio-duration';
import { renderMedia, selectComposition } from '@remotion/renderer';
import express from 'express';
import { google } from 'googleapis';
import https from 'https';
import http from 'http';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const rendererDir = path.resolve(root, 'apps/renderer');
const topicHistoryPath = path.resolve(__dirname, 'topic-history.json');
const outDir = path.resolve(rendererDir, 'out');
const buildDir = path.resolve(rendererDir, 'build');
const publicDir = path.resolve(rendererDir, 'public');

if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

['bgm.mp3', 'logo.png'].forEach(asset => {
    const src = path.resolve(publicDir, asset);
    const dest = path.resolve(outDir, asset);
    if (fs.existsSync(src) && !fs.existsSync(dest)) fs.copyFileSync(src, dest);
});

const assetApp = express();
assetApp.use(express.static(outDir));
const assetServer = assetApp.listen(4000, () => console.log('에셋 서버: http://localhost:4000'));

// ── 뉴스 RSS 크롤링 ──────────────────────────────────────────────────────────

const RSS_SOURCES = [
    'https://news.google.com/rss?hl=ko&gl=KR&ceid=KR:ko&num=30',
    'https://rss.donga.com/total.xml',
    'https://www.chosun.com/arc/outboundfeeds/rss/?outputType=xml',
];

// 제외할 키워드: 연예/스포츠/인물 중심 기사
const EXCLUDE_KEYWORDS = [
    '결혼', '이혼', '열애', '스캔들', '열정', '연애', '임신', '출산',
    '아이돌', 'K팝', '콘서트', '팬미팅', '팬클럽', '뮤직비디오',
    '야구', '축구', '농구', '골프', '테니스', '선수', '감독', '리그', '경기', '시합', '우승',
    '드라마', '예능', '영화', '배우', '가수', '연기', '시청률',
    '별세', '사망', '부고',
];

function fetchRSS(url: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const mod = url.startsWith('https') ? https : http;
        const req = (mod as any).get(url, { timeout: 8000, headers: { 'User-Agent': 'Mozilla/5.0' } }, (res: any) => {
            let data = '';
            res.on('data', (chunk: any) => data += chunk);
            res.on('end', () => resolve(data));
        });
        req.on('error', reject);
        req.on('timeout', () => reject(new Error('RSS fetch timeout')));
    });
}

function parseRSSItems(xml: string): { title: string; description: string; pubDate?: Date }[] {
    const items: { title: string; description: string; pubDate?: Date }[] = [];
    const itemBlocks = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
    for (const block of itemBlocks) {
        const titleMatch = block.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>/) ||
                          block.match(/<title>([\s\S]*?)<\/title>/);
        const descMatch  = block.match(/<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/) ||
                          block.match(/<description>([\s\S]*?)<\/description>/);
        const pubMatch   = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
        const title = (titleMatch?.[1] || '').replace(/<[^>]+>/g, '').trim();
        const desc  = (descMatch?.[1]  || '').replace(/<[^>]+>/g, '').trim().slice(0, 150);
        const pubDate = pubMatch ? new Date(pubMatch[1].trim()) : undefined;
        if (title) items.push({ title, description: desc, pubDate });
    }
    return items;
}

const NEWS_MAX_AGE_HOURS = 24;

async function fetchTopNews(): Promise<string> {
    const allItems: { title: string; description: string; pubDate?: Date }[] = [];
    const cutoff = new Date(Date.now() - NEWS_MAX_AGE_HOURS * 60 * 60 * 1000);

    for (const url of RSS_SOURCES) {
        try {
            const xml = await fetchRSS(url);
            allItems.push(...parseRSSItems(xml));
        } catch { /* 소스별 실패 무시 */ }
    }

    // 최신 기사만 (48시간 이내, pubDate 없는 경우 포함)
    const fresh = allItems.filter(item =>
        !item.pubDate || isNaN(item.pubDate.getTime()) || item.pubDate >= cutoff
    );

    if (fresh.length < 5) {
        console.log(`[RSS] 최신 기사 부족 (${fresh.length}개) → 전체 기사 사용`);
        allItems.forEach(item => fresh.includes(item) || fresh.push(item));
    }

    // 중복 제거
    const seen = new Set<string>();
    const deduped = fresh.filter(item => {
        const key = item.title.slice(0, 20);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });

    // 연예/스포츠/인물 중심 기사 필터링
    const filtered = deduped.filter(item =>
        !EXCLUDE_KEYWORDS.some(kw => item.title.includes(kw) || item.description.includes(kw))
    );

    const top = filtered.slice(0, 20);
    if (top.length === 0) return '';

    console.log(`[RSS] 최신 기사 ${top.length}개 선정 (기준: 최근 ${NEWS_MAX_AGE_HOURS}시간)`);
    return top.map((item, i) =>
        `${i + 1}. ${item.title}${item.description ? ` — ${item.description}` : ''}`
    ).join('\n');
}

// ── 주제 중복 방지 ────────────────────────────────────────────────────────────

type TopicEntry = { date: string; hook: string; title: string };

function loadRecentTopics(days: number): TopicEntry[] {
    if (!fs.existsSync(topicHistoryPath)) return [];
    try {
        const all: TopicEntry[] = JSON.parse(fs.readFileSync(topicHistoryPath, 'utf-8'));
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - days);
        const cutoffStr = cutoff.toISOString().split('T')[0];
        return all.filter(e => e.date >= cutoffStr);
    } catch { return []; }
}

function saveTopicEntry(entry: TopicEntry) {
    let all: TopicEntry[] = [];
    if (fs.existsSync(topicHistoryPath)) {
        try { all = JSON.parse(fs.readFileSync(topicHistoryPath, 'utf-8')); } catch {}
    }
    all.push(entry);
    // 7일 이상 된 항목 정리
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const cutoffStr = cutoff.toISOString().split('T')[0];
    const pruned = all.filter(e => e.date >= cutoffStr);
    fs.writeFileSync(topicHistoryPath, JSON.stringify(pruned, null, 2), 'utf-8');
}

// ── API 헬퍼 ─────────────────────────────────────────────────────────────────

async function geminiText(prompt: string): Promise<string> {
    const delays = [30_000, 60_000, 120_000]; // 30s, 60s, 120s
    for (let attempt = 0; attempt <= delays.length; attempt++) {
        try {
            const res = await axios.post(
                `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
                { contents: [{ parts: [{ text: prompt }] }] },
                { headers: { 'Content-Type': 'application/json' } }
            );
            return res.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        } catch (err: any) {
            const status = err?.response?.status;
            if (status === 429 && attempt < delays.length) {
                const wait = delays[attempt];
                console.log(`  ⚠️ Gemini 429 한도 초과 (시도 ${attempt + 1}/${delays.length}), ${wait / 1000}초 후 재시도...`);
                await new Promise(r => setTimeout(r, wait));
            } else {
                throw err;
            }
        }
    }
    throw new Error('Gemini 최대 재시도 초과');
}

async function generateTTS(text: string, outPath: string): Promise<string> {
    const res = await axios.post(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${process.env.GOOGLE_API_KEY}`,
        {
            input: { text },
            voice: { languageCode: 'ko-KR', name: 'ko-KR-Neural2-C' },
            audioConfig: { audioEncoding: 'MP3', speakingRate: 1.05, pitch: 2 },
        }
    );
    fs.writeFileSync(outPath, Buffer.from(res.data.audioContent, 'base64'));
    return `http://localhost:4000/${path.basename(outPath)}`;
}

async function generateImage(prompt: string, outPath: string): Promise<string> {
    if (fs.existsSync(outPath)) return `http://localhost:4000/${path.basename(outPath)}`;
    const refined = `Photorealistic news documentary photograph, DSLR camera quality, natural lighting, cinematic depth of field. If people are shown, they must be attractive Korean individuals with K-pop idol or Korean actor/actress appearance — beautiful, handsome, stylish, youthful. CRITICAL RULE — absolutely zero text anywhere: no letters, no words, no numbers, no Korean, no English, no Chinese, no Japanese, no Arabic, no captions, no subtitles, no signs, no billboards, no banners, no posters, no newspapers, no books, no screens displaying text, no name tags, no price tags, no logos, no watermarks, no labels. Pure visual scene only. ${prompt}`;

    // Imagen 4.0 — 9:16 세로 비율 직접 지원
    const res = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/imagen-4.0-generate-001:predict?key=${process.env.GEMINI_API_KEY}`,
        {
            instances: [{ prompt: refined }],
            parameters: { sampleCount: 1, aspectRatio: '9:16' },
        },
        { headers: { 'Content-Type': 'application/json' } }
    );

    const prediction = res.data?.predictions?.[0];
    if (prediction?.bytesBase64Encoded) {
        fs.writeFileSync(outPath, Buffer.from(prediction.bytesBase64Encoded, 'base64'));
        return `http://localhost:4000/${path.basename(outPath)}`;
    }

    console.warn(`    이미지 생성 실패 (응답 없음): ${prompt.slice(0, 40)}`);
    return '';
}

const TARGET_CHANNEL_ID = process.env.YOUTUBE_CHANNEL_ID || 'UC0K921_7ADGPGFOFGdKd8Aw';

function createYouTubeClient() {
    const oauth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
    oauth.setCredentials({ refresh_token: process.env.YOUTUBE_REFRESH_TOKEN });
    return google.youtube({ version: 'v3', auth: oauth });
}

async function verifyChannel() {
    const yt = createYouTubeClient();
    const res = await yt.channels.list({ part: ['snippet'], mine: true });
    const channels = res.data.items || [];
    const matched = channels.find(ch => ch.id === TARGET_CHANNEL_ID);
    if (!matched) {
        const names = channels.map(ch => `${ch.snippet?.title} (${ch.id})`).join(', ');
        throw new Error(`잘못된 채널 인증! 현재 채널: ${names}\n대상 채널 ID: ${TARGET_CHANNEL_ID}\n.env의 YOUTUBE_REFRESH_TOKEN을 뉴뉴스레포트 채널 토큰으로 재발급하세요.`);
    }
    console.log(`✅ 채널 확인: ${matched.snippet?.title} (${matched.id})`);
}

async function uploadToYouTube(videoPath: string, meta: { title: string; description: string; tags: string[] }) {
    const yt = createYouTubeClient();

    console.log(`  업로드 중: ${meta.title}`);
    const res = await yt.videos.insert({
        part: ['snippet', 'status'],
        requestBody: {
            snippet: { title: meta.title, description: meta.description, tags: meta.tags, categoryId: '25', defaultLanguage: 'ko' },
            status: { privacyStatus: 'public', selfDeclaredMadeForKids: false },
        },
        media: { body: fs.createReadStream(videoPath) },
    }, { onUploadProgress: (e) => process.stdout.write(`\r  ${(e.bytesRead / 1e6).toFixed(1)} MB`) });

    const videoId = res.data.id!;
    console.log(`\n  ✅ 업로드 완료: https://youtu.be/${videoId}`);
    // 썸네일은 영상 첫 1초(thumbnailFrames)가 자동으로 Shorts 썸네일 역할을 함 — API 업로드 불필요

    return videoId;
}

// ── 메인 ─────────────────────────────────────────────────────────────────────

async function renderAndUpload(script: any, index: number) {
    const id = `today_${Date.now()}_${index}`;
    console.log(`\n${'='.repeat(60)}`);
    console.log(`[영상 ${index + 1}] ${script.hook.slice(0, 50)}...`);

    // TTS
    console.log('  TTS 생성 중...');
    const hookMp3  = path.resolve(outDir, `${id}_hook.mp3`);
    const bodyMp3  = path.resolve(outDir, `${id}_body.mp3`);
    const outroMp3 = path.resolve(outDir, `${id}_outro.mp3`);

    // CTA TTS — 고정 문구, outDir에 캐싱 (매 실행마다 재생성 방지)
    const ctaMp3  = path.resolve(outDir, 'cta.mp3');
    const CTA_TEXT = '빠르고 정확하게 팩트만! 뉴뉴스 리포트 구독해 주세요.';
    if (!fs.existsSync(ctaMp3)) {
        console.log('  CTA TTS 생성 중 (최초 1회)...');
        await generateTTS(CTA_TEXT, ctaMp3);
    }

    const audioPaths = {
        hook:  await generateTTS(script.hook,  hookMp3),
        body:  await generateTTS(script.body,  bodyMp3),
        outro: await generateTTS(script.outro, outroMp3),
        cta:   `http://localhost:4000/cta.mp3`,
    };

    // 프레임 계산
    const hookFrames  = Math.ceil(await getAudioDurationInSeconds(hookMp3)  * 30);
    const bodyFrames  = Math.ceil(await getAudioDurationInSeconds(bodyMp3)  * 30);
    const outroFrames = Math.ceil(await getAudioDurationInSeconds(outroMp3) * 30);
    const ctaFrames   = Math.ceil(await getAudioDurationInSeconds(ctaMp3)   * 30);
    const logoFrames  = 60;  // 2초 (이탈 방지)
    const thumbnailFrames = 30; // 첫 1초: 썸네일 프레임
    const totalFrames = thumbnailFrames + hookFrames + ctaFrames + bodyFrames + outroFrames + logoFrames + 30;
    console.log(`  프레임: hook=${hookFrames} cta=${ctaFrames} body=${bodyFrames} outro=${outroFrames} 합계=${totalFrames} (${(totalFrames / 30).toFixed(1)}초)`);

    // 이미지 + 캡션 추출 (visualPrompts가 {prompt, caption} 객체 배열이면 분리)
    console.log('  배경 이미지 생성 중...');
    const imageUrls: string[] = [];
    const captions: string[] = [];
    for (let i = 0; i < script.visualPrompts.length; i++) {
        const vp = script.visualPrompts[i];
        const promptText = typeof vp === 'object' ? (vp.prompt || '') : String(vp);
        const caption    = typeof vp === 'object' ? (vp.caption || '') : '';
        const imgPath = path.resolve(outDir, `${id}_bg_${i}.jpg`);
        const url = await generateImage(promptText, imgPath).catch(() => '');
        if (url) { imageUrls.push(url); captions.push(caption); }
    }
    // 이미지 0개면 일반적인 뉴스 배경으로 재시도
    if (imageUrls.length === 0) {
        console.log('  ⚠️ 이미지 전체 실패 — 일반 뉴스 배경으로 재시도...');
        const fallbackPrompts = [
            'Aerial view of a modern city skyline at dusk, warm golden light reflecting off glass buildings, cinematic mood',
            'Close-up of a professional news anchor desk with dramatic studio lighting, shallow depth of field',
            'Wide shot of a busy metropolitan intersection at night, neon lights and car trails, cinematic atmosphere',
        ];
        for (let i = 0; i < fallbackPrompts.length; i++) {
            const imgPath = path.resolve(outDir, `${id}_bg_fb_${i}.jpg`);
            const url = await generateImage(fallbackPrompts[i], imgPath).catch(() => '');
            if (url) { imageUrls.push(url); captions.push(''); }
        }
        console.log(`  폴백 이미지 ${imageUrls.length}개 생성됨`);
    } else {
        console.log(`  이미지 ${imageUrls.length}개 생성됨`);
    }

    // Remotion 렌더
    console.log('  렌더링 중...');
    const inputProps = { thumbnailText: script.thumbnailText, targetPlatform: 'shorts', imageUrls, captions, hookFrames, ctaFrames, bodyFrames, outroFrames, logoFrames, thumbnailFrames, audioPaths, scriptText: script };
    const composition = await selectComposition({ serveUrl: buildDir, id: 'worldnews-v1', inputProps } as any);
    composition.durationInFrames = totalFrames;

    const tmpPath = path.resolve(outDir, `${id}_tmp.mp4`);
    const finalPath = path.resolve(outDir, `${id}.mp4`);

    // renderMedia 재시도 (포트 3000 일시 오류 대비)
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            await renderMedia({ composition, serveUrl: buildDir, codec: 'h264', outputLocation: tmpPath, inputProps,
                onProgress: (p: any) => process.stdout.write(`\r  진행률: ${Math.round((typeof p === 'number' ? p : p?.progress ?? 0) * 100)}%   `) });
            break;
        } catch (err: any) {
            if (attempt < 3) {
                console.log(`\n  렌더링 실패 (시도 ${attempt}/3), 60초 후 재시도...`);
                console.log(`  오류: ${err?.message?.split('\n')[0]}`);
                await new Promise(r => setTimeout(r, 60_000));
            } else {
                throw err;
            }
        }
    }
    console.log('\n  렌더 완료');

    // FFmpeg
    const ffmpegBin = process.env.FFMPEG_PATH || 'ffmpeg';
    try {
        execSync(`"${ffmpegBin}" -y -i "${tmpPath}" -c:v libx264 -profile:v main -level 4.0 -preset fast -crf 23 -pix_fmt yuv420p -r 30 -vf "scale=1080:1920" -c:a aac -b:a 128k -movflags +faststart "${finalPath}"`, { stdio: 'pipe' });
        fs.unlinkSync(tmpPath);
    } catch { if (fs.existsSync(tmpPath)) fs.renameSync(tmpPath, finalPath); }

    // YouTube 메타데이터 생성
    console.log('  YouTube 메타데이터 생성 중...');
    let title = script.hook.slice(0, 65) + ' #shorts';
    let description = `${script.body}\n\n💬 댓글로 의견 남겨주세요!\n🔔 구독 + 알림 설정으로 매일 핵심 뉴스를!\n\n#뉴스 #한국뉴스 #shorts #오늘의뉴스`;
    let comment = `여러분은 이 뉴스에 대해 어떻게 생각하시나요? 찬성 👍 반대 👎 댓글로 알려주세요!`;

    try {
        const metaPrompt = `한국 뉴스 유튜브 쇼츠 대본을 바탕으로 메타데이터를 JSON으로 생성하세요.
훅: ${script.hook}
본문: ${script.body.slice(0, 200)}

제목 작성 규칙 (중요):
- 80자 이내, 이모지 1~2개
- 제목만 읽어도 무슨 내용인지 정확히 알 수 있어야 함 — 핵심 사실(주체+행동+결과)을 제목에 담을 것
- 구체적 수치·퍼센트·금액·기업명·국가명·인물명 반드시 포함
- 감탄사나 자극적 표현은 1개만 허용, 나머지는 구체적 사실로 채울 것
- 실제 한국 뉴스 유튜브 제목 형식 참고:
  "美, 이란 핵시설 공습 경고…호르무즈 봉쇄 시 유가 150달러 전망"
  "삼성전자 1분기 영업이익 6조 '어닝쇼크'…주가 7% 급락"
  "韓 가계부채 GDP 100% 돌파…OECD 최고 수준 경고"
  "트럼프, 한국산 전기차 25% 관세 부과 확정…현대·기아 직격탄"
  "서울 전세사기 피해 2만 건 돌파…보증금 돌려받을 방법은?"
- 나쁜 예(내용 불명확): "결국 터졌다! 세계 경제 충격 경고" → 무슨 경고인지 모름
- 좋은 예(사실 명확): "🔥美 이란 석유시설 공격 시사…국제유가 10% 급등, 韓 물가 비상"

반드시 아래 JSON만 출력:
{"title":"(80자 이내, 이모지 포함, 클릭 유발 강한 제목)","description":"(핵심요약 2문장\\n\\n세부내용 3~4줄\\n\\n💬 여러분의 생각을 댓글로!\\n🔔 구독+알림 설정으로 핵심 뉴스 매일!\\n\\n#뉴스 #한국뉴스 #shorts #오늘의뉴스)","topic":"(이 뉴스와 관련한 찬반 토론 질문 1개, 50자 이내, 이모지 포함)"}`;
        const raw = await geminiText(metaPrompt);
        const m = raw.match(/\{[\s\S]*\}/);
        if (m) {
            const meta = JSON.parse(m[0]);
            title = (meta.title || title).slice(0, 100) + ' #shorts';
            description = meta.description || description;
            const topic = meta.topic || '여러분은 어떻게 생각하시나요? 💬';
            comment = `매일 실시간 주요 뉴스 요약 올립니다.\n구독하고 받아보세요 🌍\n\n${topic}`;
        }
    } catch (e: any) { console.warn('  메타데이터 생성 실패, 기본값 사용:', e.message); }

    console.log(`  제목: ${title}`);

    // 업로드 (썸네일: 첫 번째 배경 이미지 → 16:9 변환)
    const tags = ['#뉴스', '#한국뉴스', '#shorts', '#오늘의뉴스', '#쇼츠'];
    const videoId = await uploadToYouTube(finalPath, { title, description, tags });

    // 댓글 (고정 문구 + 토론 주제)
    try {
        const yt = createYouTubeClient();
        await yt.commentThreads.insert({
            part: ['snippet'],
            requestBody: { snippet: { videoId, topLevelComment: { snippet: { textOriginal: comment } } } },
        });
        console.log(`  💬 댓글 게시 완료`);
    } catch { console.warn('  댓글 게시 실패'); }

    // 업로드 완료 후 임시 파일 삭제 (용량 절약)
    const tempFiles = [
        hookMp3, bodyMp3, outroMp3, finalPath,
        ...Array.from({ length: script.visualPrompts.length }, (_, i) =>
            path.resolve(outDir, `${id}_bg_${i}.jpg`)),
    ];
    let deletedCount = 0;
    for (const f of tempFiles) {
        try { if (fs.existsSync(f)) { fs.unlinkSync(f); deletedCount++; } } catch {}
    }
    console.log(`  🗑️  임시 파일 ${deletedCount}개 삭제 완료`);

    return videoId;
}

async function main() {
    // 채널 검증 — 잘못된 채널에 업로드되는 것을 방지
    await verifyChannel();

    const today = new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });

    console.log('\n' + '='.repeat(60));
    console.log(`  오늘의 핫 뉴스 1편 자동 제작 & 업로드`);
    console.log(`  날짜: ${today}`);
    console.log('='.repeat(60));

    // 뉴스 RSS 크롤링
    console.log('\n[1] 뉴스 RSS 크롤링 중...');
    const newsContext = await fetchTopNews().catch(() => '');
    if (newsContext) {
        const count = newsContext.split('\n').length;
        console.log(`  RSS 기사 ${count}개 수집 완료`);
    } else {
        console.log('  RSS 수집 실패 — Gemini 자체 판단으로 진행');
    }

    // Gemini로 오늘 날짜 기반 핫 뉴스 1개 선택 및 대본 생성
    console.log('\n[2] Gemini로 대본 생성 중...');

    const recentTopics = loadRecentTopics(3);
    const avoidSection = recentTopics.length > 0
        ? `\n⚠️ 아래 주제들은 최근 3일 이내 이미 다룬 주제입니다. 절대 선택 금지:\n${recentTopics.map(t => `- "${t.hook}" (${t.date})`).join('\n')}\n`
        : '';

    const newsSection = newsContext
        ? `\n아래는 오늘(${today}) 실제 한국 주요 뉴스 RSS에서 가져온 헤드라인입니다. 반드시 이 중에서 가장 조회수가 높고 사람들이 관심 가질 주제를 선택하세요:\n\n${newsContext}\n`
        : '';

    const forcedTopic = process.argv[2] || '';
    const topicDirective = forcedTopic
        ? `\n🎯 필수 주제 지정: "${forcedTopic}" — 반드시 이 주제로 대본을 작성하세요. RSS 헤드라인에서 관련 기사를 찾되, 없으면 오늘 날짜 기준 최신 정보로 작성하세요.\n`
        : '';

    const scriptPrompt = `유튜브 쇼츠용 한국 뉴스 대본을 작성하세요.${newsSection}${avoidSection}${topicDirective}

선택 기준:
- ${forcedTopic ? `"${forcedTopic}" 관련 최신 뉴스를 기반으로 대본 작성` : '위 RSS 헤드라인 중 경제·세계·사회 분야에서 가장 충격적이고 파급력 큰 주제 1개 선택'}
- 특정 인물(정치인·연예인) 개인 발언·행동 위주 기사는 제외 — 정책·사건·경제 이슈 우선
- 제목만 보고도 클릭하고 싶은 주제 선택

대본 요구사항:
- 존댓말, 뉴스 앵커 톤, 완결된 문장만 사용
- 기업명·지역명·수치 등 고유명사 반드시 구체적으로 명시 ("국내 기업", "한 정치인" 같은 모호한 표현 절대 금지)
- 시청자가 "어디서?", "누가?", "얼마나?" 의문이 남지 않도록 핵심 사실 명확히 전달
- ⚠️ 절대 금지: 출력 텍스트에 "(17자)", "(24자)" 같은 글자 수 표기, 괄호 안 메타 설명을 포함하지 마세요. 순수 대본 문장만 출력하세요.

구조:
- hook: 가장 충격적인 사실 1~2문장, 각 문장 15~30자 내외
- body: 배경 1~2문장 + 핵심사실 3~4문장 + 영향·전망 1~2문장, 총 6~8문장, 각 문장 15~30자 내외
- outro: 마무리 + 의견 유도, 15~25자 내외

반드시 아래 JSON 형식으로만 출력 (value에는 순수 대본 문장만, 메타 정보 금지):
[
  {
    "hook": "실제 대본 문장을 여기에 작성",
    "body": "실제 대본 문장을 여기에 작성. 문장과 문장 사이는 마침표로 구분",
    "outro": "실제 대본 문장을 여기에 작성",
    "thumbnailText": "2줄, 각 줄 최대 8자, \\n으로 구분 — 충격·공포·분노·호기심을 강하게 자극 (예: '이게 실화?\\n전국 발칵' / '결국 터졌다\\n파장 어디까지?' / '충격 반전\\n우리 돈이?')",
    "visualPrompts": [
      {"prompt": "English image prompt ONLY — photorealistic scene, NO text/letters/numbers/signs/billboards/screens/newspapers/books of any kind anywhere. Korean context if relevant ('South Korea', 'Korean'). People must be 'attractive Korean, K-pop idol appearance'. Describe only objects, environment, people, lighting, mood. Scene 1.", "caption": "이 장면 핵심 사실 한글 15자 이내"},
      {"prompt": "Scene 2 — same strict rules: zero text, zero signs, zero writing anywhere in image.", "caption": "Scene 2 한글 캡션 15자 이내"},
      {"prompt": "Scene 3 — same strict rules: zero text, zero signs, zero writing anywhere in image.", "caption": "Scene 3 한글 캡션 15자 이내"},
      {"prompt": "Scene 4 — same strict rules: zero text, zero signs, zero writing anywhere in image.", "caption": "Scene 4 한글 캡션 15자 이내"},
      {"prompt": "Scene 5 — same strict rules: zero text, zero signs, zero writing anywhere in image.", "caption": "Scene 5 한글 캡션 15자 이내"}
    ]
  }
]`;

    const raw = await geminiText(scriptPrompt);
    const jsonMatch = raw.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
        console.error('대본 생성 실패:', raw.slice(0, 300));
        assetServer.close();
        process.exit(1);
    }

    const scripts = JSON.parse(jsonMatch[0]);
    // Gemini가 배열을 반환하는 경우 방어 처리
    const toStr = (v: any) => Array.isArray(v) ? v.join(' ') : String(v ?? '');
    scripts.forEach((s: any) => { s.hook = toStr(s.hook); s.body = toStr(s.body); s.outro = toStr(s.outro); });
    console.log(`  대본 ${scripts.length}개 생성 완료`);
    scripts.forEach((s: any, i: number) => console.log(`  [${i + 1}] ${s.hook}`));

    // ── TTS 길이 추정 및 문장 단위 자동 축약 ─────────────────────────────────
    // Korean TTS @ speakingRate 1.05 ≈ 3.75자/초 (문장 간 쉼·구두점 포함 실측 기준)
    // 영상 오버헤드: thumbnailFrames(1초) + logoFrames(3초) + buffer(1초) = 5초
    const KO_CPS  = 3.75;   // chars per second (with pauses)
    const OVERHEAD = 5;     // fixed overhead seconds
    const MAX_SEC  = 60;    // 절대 최대 영상 길이(초)

    // 문장 단위로 분리 (. ! ? 。！？ 기준, 완결된 문장 유지)
    const splitSentences = (text: string): string[] =>
        (text.match(/[^.!?。！？]*[.!?。！？]+/g) || [text]).map(s => s.trim()).filter(Boolean);

    scripts.forEach((s: any, idx: number) => {
        const noSpace  = (t: string) => t.replace(/\s/g, '').length;
        const hookSec  = noSpace(s.hook)  / KO_CPS;
        const outroSec = noSpace(s.outro) / KO_CPS;
        const bodySec  = noSpace(s.body)  / KO_CPS;
        const estimated = OVERHEAD + hookSec + bodySec + outroSec;

        console.log(`  [${idx + 1}] 예상 길이: ${estimated.toFixed(1)}초 (훅 ${hookSec.toFixed(1)}s + 본문 ${bodySec.toFixed(1)}s + 아웃트로 ${outroSec.toFixed(1)}s)`);

        if (estimated > MAX_SEC) {
            // 문장 단위로 끝에서부터 제거 — 절대 문장 중간을 자르지 않음
            const sentences = splitSentences(s.body);
            while (sentences.length > 1) {
                const joined  = sentences.join(' ').trim();
                const totalSec = OVERHEAD + hookSec + noSpace(joined) / KO_CPS + outroSec;
                if (totalSec <= MAX_SEC) break;
                sentences.pop(); // 가장 덜 중요한 마지막 문장 제거
            }
            s.body = sentences.join(' ').trim();

            const newSec = OVERHEAD + hookSec + noSpace(s.body) / KO_CPS + outroSec;
            console.log(`  ⚡ 문장 단위 축약 (${sentences.length}문장 유지) → 예상 ${newSec.toFixed(1)}초`);
        }
    });

    // 영상 1개 제작 & 업로드
    const videoIds: string[] = [];
    const videoId = await renderAndUpload(scripts[0], 0);
    videoIds.push(videoId);

    // 주제 기록 (3일간 중복 방지)
    const todayIso = new Date().toISOString().split('T')[0];
    saveTopicEntry({ date: todayIso, hook: scripts[0].hook, title: scripts[0].hook.slice(0, 50) });
    console.log(`  📋 주제 기록 저장: ${scripts[0].hook.slice(0, 40)}`);
    if (recentTopics.length > 0) {
        console.log(`  🚫 회피한 최근 주제: ${recentTopics.map(t => t.hook.slice(0, 20)).join(', ')}`);
    }

    console.log('\n' + '='.repeat(60));
    console.log('  ✅ 오늘의 업로드 완료!');
    videoIds.forEach((id, i) => console.log(`  [${i + 1}] https://youtu.be/${id}`));
    console.log('='.repeat(60) + '\n');

    assetServer.close();
    process.exit(0);
}

main().catch(err => {
    console.error('실패:', err);
    assetServer.close();
    process.exit(1);
});
