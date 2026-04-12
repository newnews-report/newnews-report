/**
 * 가장 최근 렌더링된 short 영상을 직접 YouTube에 업로드
 * (publisher 워커 큐를 거치지 않고 바로 실행)
 */
import { PrismaClient } from '@news-pipeline/db';
import { google } from 'googleapis';
import axios from 'axios';
import fs from 'fs';
import { Readable } from 'stream';

const prisma = new PrismaClient();

function getOAuthClient() {
    const oauth2Client = new google.auth.OAuth2(
        process.env.YOUTUBE_CLIENT_ID,
        process.env.YOUTUBE_CLIENT_SECRET
    );
    oauth2Client.setCredentials({ refresh_token: process.env.YOUTUBE_REFRESH_TOKEN });
    return oauth2Client;
}

async function generateMetadata(script: { hook: string; body: string; outro: string; hashtags: string[] }) {
    const tagStr = script.hashtags.map(t => t.startsWith('#') ? t : `#${t}`).join(' ');
    const prompt = `한국 뉴스 유튜브 채널 SEO 매니저입니다. 아래 대본으로 메타데이터 JSON을 생성하세요.

[대본]
훅: ${script.hook}
본문: ${script.body}
아웃트로: ${script.outro}

요구사항:
1. title: 70자 이내, 이모지 1개, 숫자 포함, 첫 25자 안에 핵심 키워드
2. description: 첫 줄 호기심 유발 1문장, 빈 줄, 핵심 2-3줄, 빈 줄, "📍 매일 아침·저녁 핵심 뉴스를 30초로 정리합니다.", "🔔 구독하면 놓치지 않습니다 → @뉴뉴스리포트", 빈 줄, 해시태그 5개 (#Shorts 포함), 빈 줄, "ℹ️ 이 영상은 AI 도구를 활용하여 제작되었습니다."
3. comment: 이 뉴스 주제 맞춤 찬반 투표 댓글
4. tags: 6-8개 구체적 키워드
5. category: economy/politics/society/world/tech 중 하나

JSON만:
{"title":"...","description":"...","comment":"...","tags":["..."],"category":"society"}`;

    const res = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
        { contents: [{ parts: [{ text: prompt }] }] },
    );
    const raw = res.data.candidates[0].content.parts[0].text;
    const m = raw.match(/\{[\s\S]*\}/);
    return JSON.parse(m![0]);
}

async function main() {
    // 가장 최근 short 영상 찾기 (publish 안 됐거나 실패한 것)
    const renders = await prisma.render.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
            script: true,
            publishes: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
    });

    const target = renders.find(r => {
        if (!r.script.format?.includes('short')) return false;
        const lastPub = r.publishes[0];
        return !lastPub || lastPub.status !== 'published';
    });

    if (!target) {
        console.error('❌ 업로드 가능한 short 영상 없음');
        await prisma.$disconnect();
        return;
    }

    console.log(`📦 영상: ${target.id}`);
    console.log(`   훅: ${target.script.hook}`);
    console.log(`   파일: ${target.videoPath}`);

    if (!fs.existsSync(target.videoPath)) {
        console.error('❌ 영상 파일 없음:', target.videoPath);
        await prisma.$disconnect();
        return;
    }

    // 메타데이터 생성
    console.log('\n🤖 Gemini로 메타데이터 생성 중...');
    const meta = await generateMetadata({
        hook: target.script.hook,
        body: target.script.body,
        outro: target.script.outro,
        hashtags: (target.script.hashtags as string[]) || [],
    });

    console.log(`   제목: ${meta.title}`);

    // YouTube 업로드
    console.log('\n🎬 YouTube 업로드 중...');
    const oauth = getOAuthClient();
    const youtube = google.youtube({ version: 'v3', auth: oauth });

    const uploadRes = await youtube.videos.insert({
        part: ['snippet', 'status'],
        requestBody: {
            snippet: {
                title: meta.title.slice(0, 100),
                description: meta.description,
                tags: meta.tags,
                categoryId: '25',
                defaultLanguage: 'ko',
                defaultAudioLanguage: 'ko',
            },
            status: { privacyStatus: 'public', selfDeclaredMadeForKids: false },
        },
        media: { body: fs.createReadStream(target.videoPath) },
    }, {
        onUploadProgress: (evt) => {
            process.stdout.write(`\r   업로드: ${(evt.bytesRead / 1_000_000).toFixed(1)} MB`);
        },
    });
    console.log('');

    const videoId = uploadRes.data.id!;
    console.log(`✅ 완료: https://youtu.be/${videoId}`);

    // 댓글
    try {
        await youtube.commentThreads.insert({
            part: ['snippet'],
            requestBody: {
                snippet: { videoId, topLevelComment: { snippet: { textOriginal: meta.comment } } },
            },
        });
        console.log('✅ 댓글 게시');
    } catch (e: any) { console.warn('⚠️ 댓글 실패:', e.message); }

    // DB 기록
    await prisma.publish.create({
        data: {
            renderId: target.id,
            platform: 'youtube',
            status: 'published',
            errorMessage: `videoId: ${videoId}`,
        },
    });

    console.log(`\n🎉 https://youtu.be/${videoId}`);
    await prisma.$disconnect();
}

main().catch(err => {
    console.error('❌ 실패:', err.message);
    process.exit(1);
});
