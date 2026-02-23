import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import { GoogleGenerativeAI } from '@google/generative-ai';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const model = genAI.getGenerativeModel({ model: "gemini-flash-latest" });

const worker = new Worker('script', async job => {
    const { entityId, index } = job.data;

    // Determine target platform based on batch index (0-3: tiktok, 4-6: reels, 7-9: shorts)
    const platformIndex = (index || 0) % 5;
    let targetPlatform: 'tiktok' | 'reels' | 'shorts' = 'reels';
    if (platformIndex >= 3) targetPlatform = 'shorts'; // 0,1,2: reels, 3,4: shorts

    console.log(`Generating script for ${targetPlatform} (Index: ${platformIndex}) story ${entityId}`);

    // 1. Fetch data from DB
    const source = await prisma.source.findUnique({ where: { id: entityId } });
    if (!source) return;

    // 2. Call LLM to generate script
    const prompt = `
    # 지시사항: 당신은 뉴스 숏폼 콘텐츠 전문 제작 AI입니다. 아래 내용을 바탕으로 **30~45초** 분량의 숏폼 영상을 위한 고임팩트 스크립트를 작성하세요.
    
    # 핵심 요구사항:
    1. **반드시 한국어(KOREAN)로만 작성하세요.** 나레이션에 영어가 포함되어서는 안 됩니다.
    2. 뉴스 채널 특유의 신뢰감은 유지하되, 속도감 있고 군더더기 없는 스타일로 작성하세요.
    3. 전체 영상 길이는 읽었을 때 **반드시 30~45초**가 되어야 합니다 (공백 제외 **약 300~400자**).
    4. **영상 구성 규칙**:
       - **시작 2초 훅**: 시청자의 스크롤을 멈추게 할 강력하고 자극적인 첫 문장.
       - **본문**: 핵심 3포인트로 요약하여 짧고 명확하게 구성.
       - **마무리**: 질문형이나 의견 유도로 시청자 반응 유도 (예: "여러분 생각은?", "찬성 vs 반대?").
    5. **플랫폼별 최적화**: 틱톡, 인스타 릴스, 유튜브 쇼츠의 이용자 성향에 맞춰 훅 문장을 조금씩 다르게 제안하세요.
    6. **thumbnailText**: 첫 화면에 들어갈 자극적인 8~12자 내외의 한국어 문구.
    7. **visualPrompts**: 이미지 생성을 위해 **영문(ENGLISH)**으로 매우 상세하게 작성하세요 (최소 5개).
    8. 응답은 반드시 순수 JSON 형식이어야 합니다.
    
    # 뉴스 정보:
    제목: ${source.title}
    내용: ${source.cleanText}
    
    # 출력 형식 (JSON):
    {
      "thumbnailText": "자극적인 8~12자 문구 (예: '지금 난리남', '결국 결정됨')",
      "hooks": {
        "tiktok": "틱톡 성향에 맞춘 트렌디하고 도발적인 오프닝 훅",
        "reels": "인스타 감성에 맞춘 세련되 요약식 오프닝 훅",
        "shorts": "유튜브 시청층에 맞춘 정보 중심의 직관적 오프닝 훅"
      },
      "body": "뉴스 핵심 3포인트를 정리한 4~5문장 (30~45초 분량)",
      "outro": "시청자 참여를 유도하는 마무리 멘트",
      "visualPrompts": [
        "Extremely dramatic cinematic news thumbnail, high-impact text-free background imagery (English)",
        "Detailed realistic scene for news point 1 (English)",
        "Detailed realistic scene for news point 2 (English)",
        "Detailed realistic scene for news point 3 (English)",
        "Closing scene with call to action (English)"
      ],
      "hashtags": ["뉴스", "오늘의뉴스", "플랫폼특화", "이슈요약"]
    }
    `;

    try {
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const text = response.text();
        console.log('Gemini Raw Response:', text);

        // Clean markdown if present
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        const scriptData = JSON.parse(jsonMatch ? jsonMatch[0] : '{}');

        // 3. Save to DB
        const story = await prisma.story.create({
            data: {
                topic: source.title,
                summaryBullets: [scriptData.hooks[targetPlatform] || '', scriptData.body || '', scriptData.outro || ''],
                sources: { create: { sourceId: source.id } }
            }
        });

        const script = await prisma.script.create({
            data: {
                storyId: story.id, // Use the newly created story's ID
                format: 'short_multi',
                hook: scriptData.hooks[targetPlatform] || scriptData.hooks.tiktok || '', // Fallback to tiktok if targetPlatform hook is missing
                body: scriptData.body || '',
                outro: scriptData.outro || '',
                disclaimer: JSON.stringify({
                    thumbnailText: scriptData.thumbnailText,
                    hooks: scriptData.hooks,
                    targetPlatform
                }),
                visualPrompt: JSON.stringify(scriptData.visualPrompts || []),
                hashtags: scriptData.hashtags || [],
                groupId: job.data.groupId || null,
            }
        });

        // Trigger NEXT step: RENDER
        const renderQueue = new Queue('render', { connection: connection as any });
        await renderQueue.add('render', { entityId: script.id, groupId: script.groupId });

    } catch (err) {
        console.error('Failed to generate script with Gemini:', err);
    }
}, {
    connection: connection as any,
    lockDuration: 300000, // 5 minutes
    stalledInterval: 300000,
});

console.log('NLP Gemini worker started');
