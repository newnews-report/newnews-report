import { Worker } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import axios from 'axios';
import { uploadToYouTube, postComment, addToPlaylist, generateSRT, uploadCaptions } from './adapters/youtube.js';
import './longform-publisher.js';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

/**
 * Gemini REST API로 유튜브 메타데이터(제목, 설명, 첫 댓글) 생성
 */
type YouTubeCategory = 'economy' | 'politics' | 'society' | 'world' | 'tech';

interface YouTubeMetadata {
    title: string;
    description: string;
    comment: string;
    tags: string[];
    category: YouTubeCategory;
}

async function generateYouTubeMetadata(script: {
    hook: string;
    body: string;
    outro: string;
    hashtags: string[];
}): Promise<YouTubeMetadata> {
    const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
    if (!GEMINI_API_KEY) throw new Error('GEMINI_API_KEY 미설정');

    const tagStr = script.hashtags.map(t => t.startsWith('#') ? t : `#${t}`).join(' ');

    const prompt = `당신은 한국 뉴스 유튜브 채널의 전문 SEO 콘텐츠 매니저입니다.
아래 뉴스 쇼츠 대본을 바탕으로 유튜브 업로드 메타데이터를 JSON으로 생성하세요.

[대본]
훅: ${script.hook}
본문: ${script.body}
아웃트로: ${script.outro}
기존 해시태그: ${tagStr}

[요구사항]
1. title: 조회수 극대화 한국어 제목 (최대 55자, #shorts 절대 포함 금지)
   - 이모지 1개 포함 (🚨, 💥, ⚡, 🔥 등 긴급성 이모지)
   - 숫자/퍼센트 반드시 포함 (예: "3일 만에 5% 급락", "1400만명 직격탄")
   - 첫 20자 안에 가장 충격적인 키워드 배치 (모바일 피드에서 잘리는 부분 고려)
   - "...", "!" 사용으로 호기심 유발
   - [속보] 접두사는 진짜 속보일 때만 사용

2. description: 유튜브 설명란 (다음 순서로 정확히 작성)
   - 첫 줄: 호기심 유발하는 핵심 요약 1문장 (이게 Shorts 피드에 미리보기로 보임! 가장 중요)
   - 빈 줄
   - 핵심 내용 2~3줄 (검색 키워드 자연스럽게 포함)
   - 빈 줄
   - "📍 매일 아침·점심·저녁 핵심 뉴스를 30초로 정리합니다."
   - "🔔 구독하면 놓치지 않습니다 → @뉴뉴스리포트"
   - 빈 줄
   - 해시태그: ${tagStr} #뉴스 #한국뉴스 #오늘의뉴스

3. comment: 찬반 투표형 첫 댓글 (댓글 참여율 극대화 — 아래 형식 필수)
   형식: "[이모지] [찬반 질문]\n\n👍 [A 선택지]\n👎 [B 선택지]\n\n여러분의 선택은? 댓글로!"
   예시: "🔥 삼성 배터리 투자, 성공할까요?\n\n👍 대박 날 거다!\n👎 너무 늦었다...\n\n여러분의 선택은? 댓글로!"

4. tags: 이 영상의 실제 내용에 특화된 검색 태그 8~12개 배열
   - 구체적 키워드 사용 (예: "원달러환율", "코스피폭락", "유가급등", "기준금리인상")
   - 일반 태그("뉴스", "한국뉴스")는 포함하지 말 것 — 자동 추가됨
   - 각 태그는 # 없이 순수 텍스트로

5. category: 뉴스 카테고리 — 반드시 다음 중 하나: "economy", "politics", "society", "world", "tech"

반드시 아래 JSON 형식만 출력하세요 (다른 텍스트 없이):
{
  "title": "...",
  "description": "...",
  "comment": "...",
  "tags": ["태그1", "태그2", "..."],
  "category": "economy"
}`;

    const response = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
        { contents: [{ parts: [{ text: prompt }] }] },
        { headers: { 'Content-Type': 'application/json' } }
    );

    const raw = response.data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error(`Gemini 응답에서 JSON 파싱 실패: ${raw.slice(0, 200)}`);

    const parsed = JSON.parse(jsonMatch[0]);

    // Validate and normalize category
    const validCategories: YouTubeCategory[] = ['economy', 'politics', 'society', 'world', 'tech'];
    if (!validCategories.includes(parsed.category)) {
        parsed.category = 'society'; // safe default
    }

    // Ensure tags is an array
    if (!Array.isArray(parsed.tags)) {
        parsed.tags = [];
    }

    return parsed as YouTubeMetadata;
}

new Worker('publish', async job => {
    const { entityId, format } = job.data;
    console.log(`\n📤 퍼블리싱 시작: render=${entityId} format=${format}`);

    const render = await prisma.render.findUnique({
        where: { id: entityId },
        include: { script: true },
    });
    if (!render) {
        console.error('Render 레코드 없음:', entityId);
        return;
    }

    if (format !== 'short') {
        console.log(`format='${format}' — 현재 short만 지원합니다.`);
        return;
    }

    try {
        const script = render.script;
        const hashtags = (script.hashtags as string[]) || [];

        // 1. Gemini로 SEO 최적화 메타데이터 생성
        console.log('1. YouTube 메타데이터 생성 중 (Gemini)...');
        let title: string;
        let description: string;
        let comment: string;
        let videoTags: string[];
        let category: YouTubeCategory = 'society';

        try {
            const meta = await generateYouTubeMetadata({
                hook: script.hook,
                body: script.body,
                outro: script.outro,
                hashtags,
            });
            title = meta.title.substring(0, 60);
            description = meta.description;
            comment = meta.comment;
            // Merge Gemini-specific tags with base tags (no duplicates)
            const baseTags = ['뉴스', '한국뉴스', '오늘의뉴스', 'shorts'];
            videoTags = [...new Set([...meta.tags, ...baseTags])];
            category = meta.category;
            console.log(`   제목: ${title}`);
            console.log(`   태그 (${videoTags.length}개): ${videoTags.join(', ')}`);
            console.log(`   카테고리: ${category}`);
            console.log(`   댓글: ${comment}`);
        } catch (err: any) {
            console.warn('   Gemini 실패, NLP seoTitle/기본값 사용:', err.message);
            // NLP에서 생성한 seoTitle이 있으면 우선 사용
            let seoTitle = '';
            try { seoTitle = JSON.parse(script.disclaimer || '{}').seoTitle || ''; } catch {}
            title = (seoTitle || script.hook).substring(0, 90);
            const tagStr = hashtags.map(t => t.startsWith('#') ? t : `#${t}`).join(' ');
            description = `📌 오늘의 핵심 뉴스\n\n${script.hook}\n\n${script.body}\n\n💬 여러분의 생각을 댓글로 알려주세요!\n🔔 구독 + 알림 설정으로 매일 핵심 뉴스를 가장 빠르게 받아보세요.\n\n${tagStr} #뉴스 #한국뉴스 #쇼츠 #오늘의뉴스`;
            comment = `여러분은 이 뉴스를 어떻게 생각하시나요? 댓글로 의견을 남겨주세요! 💬`;
            videoTags = [...hashtags, '뉴스', '한국뉴스', '오늘의뉴스', '쇼츠'];
        }

        // 2. YouTube 업로드
        console.log('2. YouTube 업로드 중...');
        const videoId = await uploadToYouTube(render.videoPath, { title, description, tags: videoTags });

        // 3. 재생목록에 추가
        console.log('3. 재생목록 추가 중...');
        try {
            await addToPlaylist(videoId, category);
        } catch (err: any) {
            console.warn('   재생목록 추가 실패 (업로드는 성공):', err.message);
        }

        // 4. 토론 유도 첫 댓글 게시
        console.log('4. 첫 댓글 게시 중...');
        try {
            await postComment(videoId, comment);
        } catch (err: any) {
            console.warn('   댓글 게시 실패 (업로드는 성공):', err.message);
        }

        // 5. 한국어 SRT 자막 업로드 (SEO + 접근성)
        console.log('5. 자막 업로드 중...');
        try {
            const totalDuration = render.durationSec || 60;
            const srtContent = generateSRT(
                { hook: script.hook, body: script.body, outro: script.outro },
                {
                    hookSec: totalDuration * 0.15,
                    bodySec: totalDuration * 0.65,
                    outroSec: totalDuration * 0.20,
                },
            );
            await uploadCaptions(videoId, srtContent);
        } catch (err: any) {
            console.warn('   자막 업로드 실패 (영상 업로드는 성공):', err.message);
        }

        // 6. DB 기록
        await prisma.publish.create({
            data: {
                renderId: render.id,
                platform: 'youtube',
                status: 'published',
                errorMessage: `videoId: ${videoId}`,
            },
        });

        console.log(`✅ 완료: https://youtu.be/${videoId}`);

    } catch (err: any) {
        console.error('❌ 업로드 실패:', err.message);
        await prisma.publish.create({
            data: {
                renderId: render.id,
                platform: 'youtube',
                status: 'failed',
                errorMessage: err.message,
            },
        });
    }

}, {
    connection: connection as any,
    lockDuration: 600_000,
    stalledInterval: 300_000,
});

console.log('📤 Publisher worker 시작');
