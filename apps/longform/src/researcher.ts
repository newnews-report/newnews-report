import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import { GoogleGenerativeAI } from '@google/generative-ai';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const model = genAI.getGenerativeModel({
    model: 'gemini-2.5-flash',
    tools: [{ googleSearch: {} } as any],
});

new Worker('longform-research', async job => {
    const { projectId } = job.data;
    console.log(`\n🔍 [리서치] 프로젝트 ${projectId} 시작`);

    const project = await prisma.longformProject.findUnique({ where: { id: projectId } });
    if (!project) {
        console.error('프로젝트를 찾을 수 없습니다:', projectId);
        return;
    }

    await prisma.longformProject.update({
        where: { id: projectId },
        data: { status: 'researching' },
    });

    const prompt = `
당신은 한국 유튜브 뉴스 해설 채널의 전문 리서처입니다.
아래 주제에 대해 8~15분 분량의 딥다이브 영상을 제작하기 위한 리서치를 수행하세요.

주제: ${project.topic}

다음 항목을 빠짐없이 조사하세요:

1. **배경 (Background)**
   - 이 주제가 시작된 배경과 역사적 맥락
   - 주요 인물/기관/기업과 그들의 역할

2. **타임라인 (Timeline)**
   - 핵심 사건을 시간순으로 정리 (날짜 + 사건 + 의미)
   - 최소 5개 이상의 주요 사건

3. **현재 상황 (Current Status)**
   - 가장 최근의 동향과 뉴스
   - 현재 진행 중인 쟁점

4. **쟁점 분석 (Key Issues)**
   - 찬반 양론 또는 다양한 시각
   - 전문가/기관의 공식 입장
   - 숫자/통계 데이터 (가능한 한 구체적으로)

5. **전망 (Outlook)**
   - 향후 예상 시나리오 (최선/최악)
   - 일반 국민/시청자에게 미치는 영향

반드시 아래 JSON 형식으로 출력하세요:
{
  "background": "...",
  "timeline": [
    {"date": "YYYY-MM", "event": "...", "significance": "..."}
  ],
  "currentStatus": "...",
  "keyIssues": [
    {"issue": "...", "proArgument": "...", "conArgument": "...", "data": "..."}
  ],
  "outlook": "...",
  "keyStats": ["통계1", "통계2", "통계3"]
}
`;

    try {
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        const jsonMatch = text.match(/\{[\s\S]*\}/);

        if (!jsonMatch) {
            throw new Error('리서치 결과에서 JSON 파싱 실패');
        }

        const researchData = jsonMatch[0];
        // 파싱 검증
        JSON.parse(researchData);

        await prisma.longformProject.update({
            where: { id: projectId },
            data: {
                researchData,
                status: 'scripting',
            },
        });

        // 다음 단계: 대본 생성
        const scriptQueue = new Queue('longform-script', { connection: connection as any });
        await scriptQueue.add('longform-script', { projectId });
        console.log(`✅ [리서치] 완료 → 대본 생성 큐 추가`);

    } catch (err: any) {
        console.error(`❌ [리서치] 실패:`, err.message);
        await prisma.longformProject.update({
            where: { id: projectId },
            data: { status: 'failed' },
        });
    }
}, {
    connection: connection as any,
    lockDuration: 600_000,  // 10분
    stalledInterval: 300_000,
});

console.log('🔍 Longform 리서치 워커 시작');
