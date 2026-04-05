import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import { GoogleGenerativeAI } from '@google/generative-ai';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

const CHAPTER_STRUCTURE = [
    { index: 0, role: 'intro', label: '도입: 왜 지금 이 문제인가' },
    { index: 1, role: 'background', label: '배경: 어디서부터 시작됐나' },
    { index: 2, role: 'development', label: '전개: 무슨 일이 일어났나' },
    { index: 3, role: 'issues', label: '쟁점: 왜 논란인가' },
    { index: 4, role: 'outlook', label: '전망: 앞으로 어떻게 될까' },
];

new Worker('longform-script', async job => {
    const { projectId } = job.data;
    console.log(`\n📝 [대본 생성] 프로젝트 ${projectId} 시작`);

    const project = await prisma.longformProject.findUnique({ where: { id: projectId } });
    if (!project || !project.researchData) {
        console.error('프로젝트 또는 리서치 데이터 없음:', projectId);
        return;
    }

    const prompt = `
당신은 한국 유튜브 뉴스 해설 채널의 전문 작가입니다.
아래 [리서치 자료]를 바탕으로 8~15분 분량의 딥다이브 영상 대본을 작성하세요.

주제: ${project.topic}

[리서치 자료]:
${project.researchData}

# 대본 작성 규칙

1. **톤**: 정중하고 전문적인 뉴스 해설 체 (~습니다, ~입니다). 감정적이지 않고 사실 기반.
2. **영어 금지**: 모든 영단어는 소리나는 대로 한글 표기 (에이아이, 씨이오 등)
3. **길이**: 전체 합계 공백 제외 3000~4000자 (8~12분 분량)
4. **챕터 구조**: 반드시 5개 챕터로 구성

## 챕터별 가이드

### 챕터 0: 도입 (400~500자)
- 시청자의 관심을 잡는 충격적인 사실/숫자로 시작
- "왜 지금 이 주제를 알아야 하는지" 설명
- 영상 전체 내용을 간략히 예고

### 챕터 1: 배경 (600~800자)
- 주제의 역사적 배경과 시작점
- 주요 인물/기관 소개
- 시청자가 맥락을 이해할 수 있도록 차분히 설명

### 챕터 2: 전개 (700~900자)
- 주요 사건을 시간순으로 서술
- 구체적 날짜, 숫자, 기관명 필수
- 전환점이 되는 핵심 사건에 집중

### 챕터 3: 쟁점 (600~800자)
- 현재 진행 중인 갈등/논란 분석
- 찬반 양론을 공정하게 제시
- 전문가 의견, 통계 데이터 활용

### 챕터 4: 전망 (400~500자)
- 앞으로의 시나리오 제시
- 시청자/국민 생활에 미치는 영향
- 긴박감 있는 마무리 (질문 금지)

## 이미지 프롬프트 규칙
각 챕터에 4~6개의 영문 이미지 프롬프트를 작성하세요.
- 16:9 가로 비율 (horizontal format)
- 스타일: "Cinematic, professional documentary, 16:9, realistic, serious tone. No text."
- 챕터 내용과 직접 관련된 장면

## 출력 형식 (JSON)
{
  "seoTitle": "검색 최적화 제목 (60자 이내, 핵심 키워드 포함)",
  "description": "유튜브 설명란 2~3문장 요약",
  "hashtags": ["태그1", "태그2", "태그3", ...],
  "chapters": [
    {
      "title": "도입: 왜 지금 이 문제인가",
      "narration": "대본 텍스트...",
      "visualPrompts": ["English prompt 1", "English prompt 2", ...]
    },
    ...5개 챕터
  ]
}
`;

    try {
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        const jsonMatch = text.match(/\{[\s\S]*\}/);

        if (!jsonMatch) throw new Error('대본 JSON 파싱 실패');

        const scriptData = JSON.parse(jsonMatch[0]);
        const chapters = scriptData.chapters;

        if (!Array.isArray(chapters) || chapters.length < 5) {
            throw new Error(`챕터 수 부족: ${chapters?.length || 0}개`);
        }

        // 글자수 검증
        const totalChars = chapters.reduce(
            (sum: number, c: any) => sum + (c.narration || '').replace(/\s/g, '').length, 0
        );
        console.log(`   총 글자수 (공백 제외): ${totalChars}자`);

        if (totalChars < 2000) {
            console.warn(`⚠️ 대본이 너무 짧습니다 (${totalChars}자). 최소 2000자 필요.`);
        }

        // 챕터 DB 저장
        for (let i = 0; i < chapters.length; i++) {
            const ch = chapters[i];
            await prisma.longformChapter.create({
                data: {
                    projectId,
                    chapterIndex: i,
                    title: ch.title || CHAPTER_STRUCTURE[i]?.label || `챕터 ${i}`,
                    narration: ch.narration || '',
                    visualPrompts: ch.visualPrompts || [],
                },
            });
        }

        // 프로젝트 메타데이터 업데이트
        await prisma.longformProject.update({
            where: { id: projectId },
            data: {
                seoTitle: scriptData.seoTitle || project.topic,
                description: scriptData.description || '',
                hashtags: scriptData.hashtags || [],
                status: 'rendering',
            },
        });

        // 다음 단계: 렌더링
        const renderQueue = new Queue('longform-render', { connection: connection as any });
        await renderQueue.add('longform-render', { projectId });
        console.log(`✅ [대본 생성] ${chapters.length}챕터, ${totalChars}자 → 렌더링 큐 추가`);

    } catch (err: any) {
        console.error(`❌ [대본 생성] 실패:`, err.message);
        await prisma.longformProject.update({
            where: { id: projectId },
            data: { status: 'failed' },
        });
    }
}, {
    connection: connection as any,
    lockDuration: 600_000,
    stalledInterval: 300_000,
});

console.log('📝 Longform 대본 생성 워커 시작');
