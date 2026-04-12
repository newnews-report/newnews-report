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
const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

// ── 뉴스 큐레이터 에이전트 ──────────────────────────────────────────────────

/** 최근 72시간 내 이미 영상으로 만든 주제 목록 — 3일간 같은 대주제 반복 방지 */
async function getRecentTopics(): Promise<string[]> {
    const since72h = new Date(Date.now() - 72 * 60 * 60 * 1000);
    const recentStories = await prisma.story.findMany({
        where: { createdAt: { gte: since72h } },
        select: { topic: true },
    });
    return recentStories.map(s => s.topic);
}

/** Gemini로 주제 유사도 필터링 — 이미 만든 주제와 같은 대주제는 제외 */
async function filterSimilarTopics(
    sources: { id: string; title: string; trustScore: number }[],
    recentTopics: string[]
): Promise<typeof sources> {
    if (recentTopics.length === 0 || sources.length === 0) return sources;

    const topicList = recentTopics.map((t, i) => `${i + 1}. ${t}`).join('\n');
    const sourceList = sources.map((s, i) => `${i + 1}. ${s.title}`).join('\n');

    const prompt = `
아래 [이미 영상으로 만든 주제]와 [후보 뉴스]를 비교하세요.
"같은 대주제"인 후보를 제외하고, "다른 대주제"인 후보의 인덱스만 출력하세요.

판단 기준:
- "같은 대주제" = 핵심 사건이 동일 (예: "추경안" 관련은 각도 달라도 같은 대주제)
- "다른 대주제" = 완전히 별개의 사건
- 새로운 수치가 있어도 대주제가 같으면 제외

[이미 영상으로 만든 주제]:
${topicList}

[후보 뉴스]:
${sourceList}

"다른 대주제"인 뉴스의 인덱스만 JSON 배열로 출력 (1-indexed, 다른 텍스트 없이):
`;

    try {
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        const jsonMatch = text.match(/\[\s*[\d,\s]*\]/);
        if (!jsonMatch) return sources;
        const validIndices: number[] = JSON.parse(jsonMatch[0]);
        const filtered = validIndices.map(i => sources[i - 1]).filter(Boolean);
        return filtered.length > 0 ? filtered : sources;
    } catch (err) {
        console.error('   주제 유사도 필터링 실패:', err);
        return sources;
    }
}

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
 * 슬롯별 파이프라인: 오전(morning) / 저녁(evening) 각 1편 업로드
 * 매일 07:00 / 19:00 KST — 총 2편/일
 * 4편→2편 축소: 알고리즘 자기 경쟁 제거, 시드 테스트 성공률 극대화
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

    // 2. 최근 6시간 뉴스 조회 (인기도순 + 이미 대본 생성된 뉴스 제외)
    const since = new Date(Date.now() - 6 * 60 * 60 * 1000);
    const usedSourceIds = (await prisma.storySource.findMany({
        select: { sourceId: true },
    })).map(s => s.sourceId);

    const recentSources = await prisma.source.findMany({
        take: 60,
        orderBy: [
            { trustScore: 'desc' },
            { publishedAt: 'desc' },
        ],
        where: {
            createdAt: { gte: since },
            id: { notIn: usedSourceIds },
        },
    });

    if (recentSources.length === 0) {
        console.warn('⚠️ 최근 6시간 내 미사용 뉴스 없음. 24시간으로 확장...');
        const fallback = await prisma.source.findMany({
            take: 20,
            orderBy: [{ trustScore: 'desc' }, { publishedAt: 'desc' }],
            where: { id: { notIn: usedSourceIds } },
        });
        recentSources.push(...fallback);
    }

    if (recentSources.length === 0) {
        console.error('❌ 뉴스 없음. 파이프라인 중단.');
        return;
    }

    // 2.4 하드코딩 키워드 필터 (Gemini가 무시하지 못하도록)
    const BANNED_KEYWORDS = [
        // 중동 분쟁
        '이스라엘', '이란', '가자', '하마스', '헤즈볼라', '레바논', '시리아',
        '팔레스타인', '네타냐후', '중동전', '중동 전쟁', '이슬람', '테헤란',
        // 극단적 사건
        '아동학대', '영아', '살해', '시신', '자살', '성폭행', '성범죄', '강간',
        '학대 사망', '암매장', '토막',
        // 선정적/정치 극단
        '혐오', '극단주의',
    ];

    const filterByKeywords = (sources: typeof recentSources) => {
        return sources.filter(s => {
            const text = `${s.title} ${s.cleanText || ''}`;
            const hit = BANNED_KEYWORDS.find(kw => text.includes(kw));
            if (hit) {
                console.log(`   🚫 금지 키워드 "${hit}" 차단: ${s.title.slice(0, 40)}...`);
                return false;
            }
            return true;
        });
    };

    const beforeBan = recentSources.length;
    const bannedFiltered = filterByKeywords(recentSources);
    console.log(`   하드코딩 필터: ${beforeBan} → ${bannedFiltered.length}개`);

    // 2.5 뉴스 큐레이터: 주제 중복 필터링
    const recentTopics = await getRecentTopics();
    console.log(`   최근 72시간 영상 주제: ${recentTopics.length}개`);

    let curatedSources = bannedFiltered;
    if (recentTopics.length > 0 && bannedFiltered.length > 0) {
        curatedSources = await filterSimilarTopics(
            bannedFiltered.map(s => ({ id: s.id, title: s.title, trustScore: s.trustScore })),
            recentTopics
        ).then(filtered => bannedFiltered.filter(s => filtered.some(f => f.id === s.id)));
        console.log(`   주제 중복 필터: ${bannedFiltered.length} → ${curatedSources.length}개`);
    }

    if (curatedSources.length === 0) {
        console.warn('⚠️ 모든 뉴스가 필터링됨. 하드코딩 필터만 적용하고 진행...');
        curatedSources = bannedFiltered;
    }
    if (curatedSources.length === 0) {
        console.error('❌ 하드코딩 필터 후에도 뉴스가 없음. 파이프라인 중단.');
        return;
    }

    // 3. Gemini로 슬롯에 맞는 핫 뉴스 1개 선택
    const slotContextMap: Record<typeof slot, string> = {
        morning: '오전 출근길 시청자 대상 — 오늘 꼭 알아야 할 핵심 뉴스',
        lunch: '점심시간 시청자 대상 — 오늘 화제가 된 핵심 뉴스',
        evening: '저녁 퇴근길 시청자 대상 — 오늘의 핵심 이슈 정리',
    };
    const slotContext = slotContextMap[slot];

    const sourceList = curatedSources.map((s, i) => {
        const score = s.trustScore > 1 ? ` [인기도:${s.trustScore.toFixed(0)}]` : '';
        return `${i + 1}.${score} [${s.provider}] ${s.title}`;
    }).join('\n');

    const prompt = `
한국 유튜브 쇼츠 채널 운영자입니다. ${slotContext}.
아래 뉴스 목록에서 조회수와 화제성이 가장 높을 뉴스 1개를 선택하세요.

선택 기준 (우선순위 순):
1. "내 돈"에 직결되는 뉴스 최우선 (물가, 금리, 환율, 부동산, 세금, 연금 등)
2. 제목에 충격적 숫자/통계가 포함된 기사 (예: "30% 폭등", "역대 최저", "1000만명")
3. 국민 대다수가 분노하거나 공감할 수 있는 뉴스
4. 제목만 봐도 "이게 진짜?"라고 반응할 만한 기사
5. 유명인/대기업/정부의 논란 또는 실패 관련

절대 금지 주제 (이 주제를 선택하면 채널이 망합니다):
- 이란, 이스라엘, 레바논, 시리아, 팔레스타인 등 중동 분쟁/전쟁 뉴스 (예외 없음!)
- 유가/유류 관련 뉴스도 중동 전쟁이 원인이면 금지 (매일 반복되는 주제 — 알고리즘 사망)
- 아동학대, 영아 사망, 성범죄 등 극단적 사건
- 한국과 직접 관계없는 외국 정치인 발언/행보
- 특정 지역에만 해당되는 뉴스 (전국적 관심 없음)
- 단순 일정/행사 보도
- 이미 며칠째 반복되는 뉴스 (새로운 팩트가 있어야 함)
- 매일 비슷한 각도로 반복되는 주제 (환율, 유가 등이 매일 나오면 시청자 피로감 극심)

주제 다양성 (중요!!):
- 최근 3일간 이미 다룬 대주제는 절대 다시 선택하지 마세요
- 경제→정치→사회→기술 등 카테고리를 돌아가며 선택하세요
- "또 이 뉴스야?" 라는 반응이 나오면 채널은 끝입니다

조회수가 높은 주제 (데이터 검증 완료):
- 한국 대기업(삼성, 현대, SK, LG) + 기술/실적/위기
- 부동산, 금리, 환율, 물가 등 가계에 직결되는 경제 뉴스
- 식품 안전, 건강 위협 등 국민 생활 밀착형 뉴스
- 국민연금, 세금, 의료 등 복지 이슈

인기도 점수 활용:
- [인기도:X] 표시가 있는 뉴스는 실제 포털 랭킹/검색량 데이터 기반입니다
- 인기도 5 이상인 뉴스를 강력히 우선 선택하세요
- [naver-ranking] 태그: 포털에서 많이 읽힌 기사
- [google-trends] 태그: 현재 실시간 검색량 급증 주제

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
        const source = curatedSources[idx - 1];
        if (!source) continue;
        await scriptQueue.add('script', { entityId: source.id, groupId, slot });
        console.log(`   📰 큐 추가: [${source.provider}] ${source.title.slice(0, 50)}...`);
        queued++;
    }

    console.log(`✅ [${slotLabel}] ${queued}개 영상 파이프라인 시작 완료 (groupId: ${groupId})`);
}
