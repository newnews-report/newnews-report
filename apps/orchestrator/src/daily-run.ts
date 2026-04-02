import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { google } from 'googleapis';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

async function checkYouTubeAuth() {
    try {
        const oauth2Client = new google.auth.OAuth2(
            process.env.YOUTUBE_CLIENT_ID,
            process.env.YOUTUBE_CLIENT_SECRET
        );
        oauth2Client.setCredentials({ refresh_token: process.env.YOUTUBE_REFRESH_TOKEN });
        await oauth2Client.getAccessToken();
        console.log('   ✅ YouTube 토큰: 정상');
    } catch (e: any) {
        console.error('   ❌ YouTube 토큰 오류:', e.message);
        console.warn('   ⚠️ YOUTUBE_REFRESH_TOKEN을 갱신하세요.');
    }
}

/**
 * 슬롯별 파이프라인: 오전(morning) / 점심(lunch) / 오후(evening) 각 1편 업로드
 * 평일: 07:00 / 12:30 / 18:00 KST | 주말: 10:00 / 15:00 / 20:00 KST
 * 총 3편/일 — 개별 영상 품질과 알고리즘 노출 최적화
 */
export async function runScheduledPipeline(slot: 'morning' | 'lunch' | 'evening') {
    const now = new Date();
    const slotLabels: Record<typeof slot, string> = {
        morning: '오전',
        lunch: '점심',
        evening: '오후',
    };
    const slotLabel = slotLabels[slot];
    console.log(`\n⏰ [${slotLabel} 슬롯] 파이프라인 시작: ${now.toLocaleString('ko-KR')}`);

    await checkYouTubeAuth();

    // 1. 뉴스 수집 트리거
    const collectQueue = new Queue('collect', { connection: connection as any });
    await collectQueue.add('collect', { entityId: `slot-${slot}-${now.toISOString().slice(0, 13)}` });

    console.log('   뉴스 수집 대기 중...');
    await new Promise(r => setTimeout(r, 20000));

    // 2. 최근 6시간 뉴스 조회 (이미 대본 생성된 뉴스 제외)
    const since = new Date(Date.now() - 6 * 60 * 60 * 1000);
    const usedSourceIds = (await prisma.storySource.findMany({
        select: { sourceId: true },
    })).map(s => s.sourceId);

    const recentSources = await prisma.source.findMany({
        take: 60,
        orderBy: { publishedAt: 'desc' },
        where: {
            createdAt: { gte: since },
            id: { notIn: usedSourceIds },
        },
    });

    if (recentSources.length === 0) {
        console.warn('⚠️ 최근 6시간 내 미사용 뉴스 없음. 24시간으로 확장...');
        const fallback = await prisma.source.findMany({
            take: 20,
            orderBy: { publishedAt: 'desc' },
            where: { id: { notIn: usedSourceIds } },
        });
        recentSources.push(...fallback);
    }

    if (recentSources.length === 0) {
        console.error('❌ 뉴스 없음. 파이프라인 중단.');
        return;
    }

    // 3. Gemini로 슬롯에 맞는 핫 뉴스 1개 선택
    const slotContextMap: Record<typeof slot, string> = {
        morning: '오전 출근길 시청자 대상 — 오늘 꼭 알아야 할 핵심 뉴스',
        lunch: '점심시간 시청자 대상 — 오늘 화제가 된 핵심 뉴스',
        evening: '저녁 퇴근길 시청자 대상 — 오늘의 핵심 이슈 정리',
    };
    const slotContext = slotContextMap[slot];

    const sourceList = recentSources.map((s, i) => `${i + 1}. [${s.provider}] ${s.title}`).join('\n');

    const prompt = `
한국 유튜브 쇼츠 채널 운영자입니다. ${slotContext}.
아래 뉴스 목록에서 조회수와 화제성이 가장 높을 뉴스 1개를 선택하세요.

선택 기준 (우선순위 순):
1. 경제/금융/부동산 뉴스 우선 (이 채널에서 조회수가 가장 높은 카테고리)
2. 제목에 숫자/통계가 포함된 기사 우선 (CTR이 높음)
3. 경제/사회적 파급력이 큰 뉴스
4. 논란/토론 유발 가능성
5. 대중의 공감 및 분노/흥미 유발

필수 조건:
- 이미 널리 알려진 뉴스보다 새로운 시각이 있는 기사 우선
- 확실하게 가장 임팩트 있는 뉴스 1개만 선택

뉴스 목록:
${sourceList}

반드시 JSON 배열로 1개 인덱스만 출력 (1-indexed, 다른 텍스트 없이):
[숫자]
`;

    let selectedIndices: number[] = [1];
    try {
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        const jsonMatch = text.match(/\[\s*\d+\s*(?:,\s*\d+\s*)?\]/);
        if (jsonMatch) selectedIndices = JSON.parse(jsonMatch[0]);
        console.log(`   Gemini 선택 인덱스: ${selectedIndices}`);
    } catch (err) {
        console.error('Gemini 선택 실패, 기본값 사용:', err);
    }

    // 4. 선택된 1개 뉴스를 script 큐에 추가
    const scriptQueue = new Queue('script', { connection: connection as any });
    const groupId = `slot_${slot}_${now.toISOString().replace(/[:.]/g, '-')}`;
    let queued = 0;

    for (const idx of selectedIndices.slice(0, 1)) {
        const source = recentSources[idx - 1];
        if (!source) continue;
        await scriptQueue.add('script', { entityId: source.id, groupId, slot });
        console.log(`   📰 큐 추가: [${source.provider}] ${source.title.slice(0, 50)}...`);
        queued++;
    }

    console.log(`✅ [${slotLabel}] ${queued}개 영상 파이프라인 시작 완료 (groupId: ${groupId})`);
}
