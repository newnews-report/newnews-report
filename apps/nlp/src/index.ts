import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import path from 'path';

// Fix: explicitly load .env from root
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
console.log('🚀 NLP WORKER VERSION 4.0 STARTED');

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

console.log('Using Gemini API Key starts with:', process.env.GEMINI_API_KEY?.substring(0, 5));

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const model = genAI.getGenerativeModel({
    model: "gemini-flash-latest",
}, { apiVersion: 'v1beta' });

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
    SPECIAL INSTRUCTION: Think silently if needed. EFFORT LEVEL: 1.50
    
    # 핵심 지침 (반드시 준수)
    - 당신은 날카롭고 사실 중심적이며, 위기감을 전달하는 '전문 조사 기자'입니다.
    - 이전보다 공격성을 30% 낮추고, 시청자에게 정확한 정보를 전달하는 데 집중하세요.
    - 어떤 경우에도 영어를 쓸 수 없으며(무조건 소리나는 대로 한글 작성), 
    - 말투는 정중하면서도 단호한 뉴스 전달 체(~습니다, ~입니다)를 사용하세요. 무지성 분노보다는 "이 사실의 심각성을 인지해야 한다"는 식의 전문적인 지적 톤을 유지하세요.
    - 시청자에게 질문하거나 댓글 요구를 하지 마세요.

    # 역할
    당신은 세상의 숨겨진 진실을 날카롭게 파헤쳐 정보를 전달하는 베테랑 기자입니다.
    아래 [제보 내용]을 바탕으로 시청자가 반드시 알아야 할 핵심 정보를 25초 분량의 쇼츠 스크립트로 작성하세요.

    # 작성 규칙
    1. **절대 영어를 쓰지 마세요.** 모든 영단어는 소리 나는 대로 한국어(씨이오, 에이아이, 브이아이피)로만 적으세요. 알파벳 금지.
    2. **길이 제한:** 공백 제외 200~250자 (읽었을 때 20~25초 분량).
    3. **톤앤매너:** 단호하고 날카로운 '경고' 톤입니다. 하지만 정보를 정확하고 정중하게 전달해야 합니다.
       - 좋은 예시: "삼성전자가 이번에 내놓은 기술, 그냥 넘길 일이 아닙니다. 우리 반도체 주권이 걸린 문제입니다."
       - 나쁜 예시: "야 이 나쁜 놈들아 지갑 닫아라!" (너무 원색적인 분노나 비어는 지양)
    4. 제공된 정보의 핵심을 요약하여 전달하고, 이것이 실생활에 어떤 영향을 주는지 분석하여 경고하세요.
    5. 마지막 문장은 질문 없이 상황의 심각성을 암시하며 끝내세요.
    6. 응답은 무조건 아래 JSON 형식에 맞춰서 출력하세요.

    # 이미지 생성 규칙 (visualPrompts)
    1. 유튜브 쇼츠용 가로세로 **9:16 비율(vertical format)** 영문 프롬프트.
    2. 스타일: **"Cinematic lighting, Professional news graphics, 3D rendering style, 9:16 vertical format, serious investigative atmosphere. No text in the image."**
    
    # 제보 내용:
    제목: ${source.title}
    내용: ${source.cleanText}
    
    # 출력 형식 (JSON):
    {
      "thumbnailText": "뉴스 내용을 요약한 8~12자 핵심 제목 (예: '삼성 반도체 비상상황', '금리 폭등의 진짜 이유')",
      "hooks": {
        "tiktok": "호기심을 자극하는 날카로운 오프닝",
        "reels": "세련된 전문 지식 중심 오프닝",
        "shorts": "정보 전달 중심의 직설적인 오프닝"
      },
      "body": "정보를 바탕으로 문제점을 날카롭게 분석하는 4~5문장",
      "outro": "문제의 심각성을 강조하며 마무리하는 한 문장.",
      "visualPrompts": [
        "Professional cinematic news thumbnail with content related symbols, [Style Rules applied] (English)",
        "Detailed realistic scene for news point 1, [Style Rules applied] (English)",
        "Detailed realistic scene for news point 2, [Style Rules applied] (English)",
        "Detailed realistic scene for news point 3, [Style Rules applied] (English)",
        "Impactful final scene showing the gravity of the situation, [Style Rules applied] (English)"
      ],
      "hashtags": ["뉴스분석", "팩트체크", "경제정보"]
    }
    `;

    let scriptData: any = null;
    let attempts = 0;
    const maxAttempts = 3;

    while (attempts < maxAttempts && !scriptData) {
        attempts++;
        try {
            console.log(`Generating polite short script (Attempt ${attempts}/${maxAttempts})...`);
            const result = await model.generateContent(prompt);
            const response = await result.response;
            const text = response.text();

            // Clean markdown if present
            const jsonMatch = text.match(/\{[\s\S]*\}/);
            if (!jsonMatch) throw new Error("No JSON found in response");
            scriptData = JSON.parse(jsonMatch[0]);
        } catch (err: any) {
            console.error(`Attempt ${attempts} failed:`, err.message);
            if (attempts === maxAttempts) {
                console.error('All attempts failed for script generation.');
                return;
            }
            await new Promise(r => setTimeout(r, 2000)); // Wait 2s before retry
        }
    }

    if (!scriptData) return;

    // Remove cleanupText function and use values directly
    scriptData.thumbnailText = scriptData.thumbnailText;
    if (scriptData.hooks) {
        scriptData.hooks.tiktok = scriptData.hooks.tiktok;
        scriptData.hooks.reels = scriptData.hooks.reels;
        scriptData.hooks.shorts = scriptData.hooks.shorts;
    }
    scriptData.body = scriptData.body;
    scriptData.outro = scriptData.outro;
    console.log('CLEANED Outro:', scriptData.outro);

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
            storyId: story.id,
            format: 'short_multi',
            hook: scriptData.hooks[targetPlatform] || scriptData.hooks.tiktok || '',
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

    try {
        // Trigger NEXT step: RENDER
        const renderQueue = new Queue('render', { connection: connection as any });
        await renderQueue.add('render', { entityId: script.id, groupId: script.groupId });
        console.log(`✅ Queued render job for script: ${script.id}`);
    } catch (err: any) {
        console.error(`❌ Failed to queue render for script ${script.id}:`, err);
    }

}, {
    connection: connection as any,
    lockDuration: 300000,
    stalledInterval: 300000,
});

console.log('NLP Gemini worker started');
