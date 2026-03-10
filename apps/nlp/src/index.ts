import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import path from 'path';

// Fix: explicitly load .env from root
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
console.log('🚀 NLP WORKER VERSION 5.0 STARTED (Weekly Digest Support)');

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const model = genAI.getGenerativeModel({
    model: "gemini-flash-latest",
}, { apiVersion: 'v1beta' });

const worker = new Worker('script', async job => {
    const { entityId, index, allEntityIds, format: jobFormat } = job.data;
    const isWeekly = jobFormat === 'weekly_digest' || !!allEntityIds;

    // 1. Fetch data from DB
    let sources: any[] = [];
    if (isWeekly && allEntityIds) {
        sources = await prisma.source.findMany({ where: { id: { in: allEntityIds } } });
    } else {
        const s = await prisma.source.findUnique({ where: { id: entityId } });
        if (s) sources = [s];
    }

    if (sources.length === 0) {
        console.error(`❌ No source found for entityId: ${entityId}`);
        return;
    }

    // 2. Determine target platform / format
    const platformIndex = (index || 0) % 5;
    let targetPlatform: 'tiktok' | 'reels' | 'shorts' = 'reels';
    if (platformIndex >= 3) targetPlatform = 'shorts';

    console.log(`Generating script [${isWeekly ? 'WEEKLY' : 'SHORT'}] for story ${entityId}`);

    // 3. Construct Prompt
    let prompt = "";
    if (isWeekly) {
        const newsList = sources.map((s, i) => `[Topic ${i + 1}]\nTitle: ${s.title}\nContent: ${s.cleanText.substring(0, 1000)}`).join('\n\n');
        prompt = `
        SPECIAL INSTRUCTION: Think silently if needed. EFFORT LEVEL: 1.50
        
        # 역할
        당신은 지난 일주일간의 주요 뉴스를 총정리하여 전달하는 '심층 보도 전문 앵커'입니다.
        제시된 여러 가지 뉴스들을 하나의 유기적인 흐름으로 엮어 약 5분 분량의 '주간 뉴스 다이제스트' 스크립트를 작성하세요.

        # 작성 지침
        1. **단호하고 전문적인 톤**: "지난 일주일, 우리가 주목해야 할 진실은 무엇일까요"와 같은 도입부로 시작하세요.
        2. **유기적 연결**: 각 뉴스 항목을 단순히 나열하지 말고, 경제-사회-국제 정세 등의 흐름에 따라 매끄럽게 연결하세요.
        3. **내용 수준**: 각 주제별로 핵심 문제점을 짚고, 그것이 우리 삶에 어떤 위협이나 변화를 주는지 심층 분석하세요.
        4. **절대 영어 금지**: 영어 표현은 무조건 소리 나는 대로 한글로만 쓰세요. (에이아이, 에프이디, 오일쇼크 등)
        5. **분량**: 읽었을 때 약 5분(300초) 분량이 되도록 상세히 작성하세요. (약 2500~3000자 내외)
        6. **자막 최적화**: 문장을 너무 길게 하지 말고, 호흡에 맞춰 나누어 작성하세요.

        # 이미지 생성 지침 (visualPrompts)
        - 가로형(16:9 horizontal format) 이미지 생성을 위한 영문 프롬프트 15~20개를 작성하세요.
        - 스타일: "Cinematic lighting, Professional news graphics, 3D rendering style, 16:9 horizontal format, high-end broadcast look. No text in the image."
        - 각 주요 장면 전환마다 적절한 배경 이미지가 배치되도록 하세요.

        # 제공된 주간 뉴스 리스트:
        ${newsList}

        # 출력 형식 (JSON):
        {
          "thumbnailText": "주간 뉴스 핵심 요약 제목",
          "body": "전체 스크립트 본문 (5분 분량)",
          "visualPrompts": ["English prompt 1", "English prompt 2"],
          "hashtags": ["주간뉴스", "경제요약", "뉴스다이제스트"]
        }
        `;
    } else {
        const source = sources[0];
        prompt = `
        SPECIAL INSTRUCTION: Think silently if needed. EFFORT LEVEL: 1.50
        
        # 핵심 지침 (반드시 준수)
        - 당신은 날카롭고 사실 중심적이며, 위기감을 전달하는 '전문 조사 기자'입니다.
        - 이전보다 공격성을 30% 낮추고, 시청자에게 정확한 정보를 전달하는 데 집중하세요.
        - 어떤 경우에도 영어를 쓸 수 없으며(무조건 소리나는 대로 한글 작성), 
        - 말투는 정중하면서도 단호한 뉴스 전달 체(~습니다, ~입니다)를 사용하세요. 
        - 시청자에게 질문하거나 댓글 요구를 하지 마세요.

        # 역할
        아래 [제보 내용]을 바탕으로 시청자가 반드시 알아야 할 핵심 정보를 25초 분량의 쇼츠 스크립트로 작성하세요.

        # 작성 규칙
        1. **절대 영어를 쓰지 마세요.** 모든 영단어는 소리 나는 대로 한국어(씨이오, 에이아이)로만 적으세요.
        2. **길이 제한:** 공백 제외 200~250자 (읽었을 때 20~25초 분량).
        3. **톤앤매너:** 단호하고 날카로운 '경고' 톤입니다. 하지만 정보를 정중하게 전달해야 합니다.
        
        # 제보 내용:
        제목: ${source.title}
        내용: ${source.cleanText}
        
        # 출력 형식 (JSON):
        {
          "thumbnailText": "핵심 제목",
          "hooks": { "tiktok": "...", "reels": "...", "shorts": "..." },
          "body": "핵심 분석 4~5문장",
          "outro": "마무리 한 문장.",
          "visualPrompts": ["Style Rules applied prompt 1"],
          "hashtags": ["뉴스분석", "팩트체크"]
        }
        `;
    }

    let scriptData: any = null;
    let attempts = 0;
    const maxAttempts = 3;

    while (attempts < maxAttempts && !scriptData) {
        attempts++;
        try {
            console.log(`Generating script (Attempt ${attempts}/${maxAttempts})...`);
            const result = await model.generateContent(prompt);
            const response = await result.response;
            const text = response.text();

            const jsonMatch = text.match(/\{[\s\S]*\}/);
            if (!jsonMatch) throw new Error("No JSON found in response");
            scriptData = JSON.parse(jsonMatch[0]);
        } catch (err: any) {
            console.error(`Attempt ${attempts} failed:`, err.message);
            if (attempts === maxAttempts) return;
            await new Promise(r => setTimeout(r, 2000));
        }
    }

    if (!scriptData) return;

    // 4. Save to DB
    const story = await prisma.story.create({
        data: {
            topic: isWeekly ? "주간 뉴스 핵심 정리" : sources[0].title,
            summaryBullets: isWeekly ? ["주간 요약"] : [scriptData.hooks?.[targetPlatform] || '', scriptData.body || '', scriptData.outro || ''],
            sources: {
                create: sources.map(s => ({ sourceId: s.id }))
            }
        }
    });

    const script = await prisma.script.create({
        data: {
            storyId: story.id,
            format: isWeekly ? 'weekly_digest' : 'short_multi',
            hook: !isWeekly ? (scriptData.hooks?.[targetPlatform] || scriptData.hooks?.tiktok || '') : '',
            body: scriptData.body || '',
            outro: scriptData.outro || '',
            disclaimer: JSON.stringify({
                thumbnailText: scriptData.thumbnailText,
                hooks: scriptData.hooks || {},
                targetPlatform
            }),
            visualPrompt: JSON.stringify(scriptData.visualPrompts || []),
            hashtags: scriptData.hashtags || [],
            groupId: job.data.groupId || null,
        }
    });

    try {
        const renderQueue = new Queue('render', { connection: connection as any });
        await renderQueue.add('render', { entityId: script.id, groupId: script.groupId });
        console.log(`✅ Queued [${isWeekly ? 'WEEKLY' : 'SHORT'}] render job for script: ${script.id}`);
    } catch (err: any) {
        console.error(`❌ Failed to queue render:`, err);
    }

}, {
    connection: connection as any,
    lockDuration: 300000,
    stalledInterval: 300000,
});

console.log('NLP Gemini worker started');
