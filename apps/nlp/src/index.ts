import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import path from 'path';

// Fix: explicitly load .env from root
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
console.log('🚀 NLP WORKER VERSION 5.0 STARTED');

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

console.log('Using Gemini API Key starts with:', process.env.GEMINI_API_KEY?.substring(0, 5));

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash",
});

const worker = new Worker('script', async job => {
    const { entityId } = job.data;
    const targetPlatform = 'shorts';

    console.log(`Generating YouTube Shorts script for story ${entityId}`);

    // 1. Fetch data from DB
    const source = await prisma.source.findUnique({ where: { id: entityId } });
    if (!source) return;

    // 2. Call LLM to generate script
    const prompt = `
    # 핵심 지침 (반드시 준수)
    ⚠️ 가장 중요한 규칙: hook + body + outro 합쳐서 공백 제외 150~200자를 절대 초과하지 마세요. 초과하면 실패입니다.
    - 당신은 날카롭고 사실 중심적이며, 위기감을 전달하는 '전문 조사 기자'입니다.
    - 공격성을 30% 낮추고, 정확한 정보 전달에 집중하세요.
    - 어떤 경우에도 영어를 쓸 수 없으며(무조건 소리나는 대로 한글 작성),
    - 말투는 정중하면서도 단호한 뉴스 전달 체(~습니다, ~입니다)를 사용하세요.
    - 시청자에게 질문하거나 댓글 요구를 하지 마세요.

    # 역할
    당신은 세상의 숨겨진 진실을 날카롭게 파헤쳐 정보를 전달하는 베테랑 기자입니다.
    아래 [제보 내용]을 바탕으로 시청자가 반드시 알아야 할 핵심 정보를 20~25초 분량의 유튜브 쇼츠 스크립트로 작성하세요.

    # 작성 규칙
    1. **절대 영어를 쓰지 마세요.** 모든 영단어는 소리 나는 대로 한국어(씨이오, 에이아이, 브이아이피)로만 적으세요. 알파벳 금지.
    2. **길이 제한 (최우선 규칙):** hook + body + outro 합계 공백 제외 150~200자 (20~25초). 200자를 넘기면 안 됩니다. body는 반드시 2문장 이내.
    3. **톤앤매너:** 단호하고 날카로운 '경고' 톤입니다. 하지만 정보를 정확하고 정중하게 전달해야 합니다.
       - 좋은 예시: "삼성전자가 이번에 내놓은 기술, 그냥 넘길 일이 아닙니다. 우리 반도체 주권이 걸린 문제입니다."
       - 나쁜 예시: "야 이 나쁜 놈들아 지갑 닫아라!" (너무 원색적인 분노나 비어는 지양)
    4. 제공된 정보의 핵심을 요약하여 전달하고, 이것이 실생활에 어떤 영향을 주는지 분석하여 경고하세요.
    5. 마지막 문장은 질문 없이, 앞으로 벌어질 일에 대한 긴박감을 주는 전망으로 끝내세요.
    6. 응답은 무조건 아래 JSON 형식에 맞춰서 출력하세요.

    # 각 필드별 작성 가이드

    ## thumbnailText (영상 상단 오버레이 텍스트)
    - 반드시 2줄로 작성하며, 줄바꿈은 \\n 으로 구분합니다.
    - 1줄: 핵심 키워드 6~8자 (예: "환율 폭등", "반도체 전쟁")
    - 2줄: 임팩트/결과 6~10자 (예: "경제 비상사태", "삼성 초비상")
    - 예시: "환율 폭등\\n경제 비상사태"

    ## hook (오프닝 첫 문장)
    - 반드시 충격적인 숫자나 구체적 사실로 시작하세요.
    - 패턴: "[숫자/사실] + 충격적 맥락"
    - 좋은 예: "원달러 환율이 1530원을 돌파했습니다."
    - 나쁜 예: "오늘 중요한 뉴스가 있습니다." (구체성 없음)

    ## body (본문 2~3문장)
    - 구조: 핵심 사실 → 시청자 실생활 영향
    - 구체적 수치, 기관명을 반드시 포함하세요. 간결하게 작성.

    ## outro (마무리 1문장)
    - 앞으로 벌어질 상황에 대한 긴박한 전망으로 끝내세요.
    - 좋은 예: "전문가들은 이 추세가 하반기까지 이어질 경우 가계 부담이 20% 이상 늘어날 것으로 경고하고 있습니다."
    - 나쁜 예: "여러분은 어떻게 생각하시나요?" (질문 금지)

    ## seoTitle (유튜브 검색 최적화 제목)
    - 최대 60자 이내의 유튜브 제목입니다.
    - 패턴: "[수치/키워드] + 핵심 임팩트...한국 경제 [영향]"
    - 예시: "원/달러 1530원 폭등! 외국인 35조원 순매도...韓 경제 '초비상'"
    - 긴박감 마커(!,...)와 구체적 숫자를 반드시 포함하세요.

    ## hashtags (8~10개)
    - 주제 특화 태그 3개: 기사 핵심 키워드 (예: 원달러환율, 코스피폭락, 유가급등)
    - 카테고리 태그 3개: 분야 분류 (예: 경제뉴스, 금융위기, 환율전망)
    - 트렌드/검색 태그 2~4개: 시의성 있는 검색어 (예: 2026경제, 주식투자, 부동산전망)

    # 이미지 생성 규칙 (visualPrompts)
    1. 유튜브 쇼츠용 가로세로 **9:16 비율(vertical format)** 영문 프롬프트.
    2. 스타일: **"Cinematic lighting, Professional news graphics, Realistic, 9:16 vertical format, serious investigative atmosphere. No text in the image."**

    # 제보 내용:
    제목: ${source.title}
    내용: ${source.cleanText}

    # 출력 형식 (JSON):
    {
      "thumbnailText": "핵심키워드 6~8자\\n임팩트 6~10자",
      "seoTitle": "유튜브 검색 최적화 제목 (최대 60자, 숫자+긴박감 필수)",
      "hook": "충격적 숫자/사실로 시작하는 직설적 오프닝 1문장",
      "body": "핵심사실→실생활영향 구조의 본문 2~3문장 (공백 제외 150~200자 중 hook·outro 제외 분량)",
      "outro": "긴박한 전망으로 끝나는 마무리 1문장",
      "visualPrompts": [
        "Professional cinematic news thumbnail with content related symbols, [Style Rules applied] (English)",
        "Detailed realistic scene for news point 1, [Style Rules applied] (English)",
        "Detailed realistic scene for news point 2, [Style Rules applied] (English)",
        "Detailed realistic scene for news point 3, [Style Rules applied] (English)",
        "Impactful final scene showing the gravity of the situation, [Style Rules applied] (English)"
      ],
      "hashtags": ["주제특화1", "주제특화2", "주제특화3", "카테고리1", "카테고리2", "카테고리3", "트렌드1", "트렌드2"]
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

    // Normalize: support both old hooks object format and new flat hook field
    const hook = scriptData.hook || (scriptData.hooks && scriptData.hooks.shorts) || '';
    let body = scriptData.body || '';
    const outro = scriptData.outro || '';
    const thumbnailText = scriptData.thumbnailText || '';
    const seoTitle = scriptData.seoTitle || '';

    // Enforce 200 char max (excluding spaces) — trim body if over
    const charCount = (hook + body + outro).replace(/\s/g, '').length;
    if (charCount > 220) {
        const sentences = body.split(/(?<=[.!?])\s*/);
        let trimmed = '';
        for (const s of sentences) {
            const test = (hook + trimmed + s + outro).replace(/\s/g, '').length;
            if (test > 200) break;
            trimmed += (trimmed ? ' ' : '') + s;
        }
        body = trimmed || sentences[0] || body;
        console.log(`⚠️ 글자수 초과 (${charCount}자) → ${(hook + body + outro).replace(/\s/g, '').length}자로 축소`);
    }

    console.log('Hook:', hook);
    console.log('SEO Title:', seoTitle);
    console.log('Outro:', outro);
    console.log(`Total chars (no space): ${(hook + body + outro).replace(/\s/g, '').length}`);

    // 3. Save to DB
    const story = await prisma.story.create({
        data: {
            topic: source.title,
            summaryBullets: [hook, body, outro],
            sources: { create: { sourceId: source.id } }
        }
    });

    const script = await prisma.script.create({
        data: {
            storyId: story.id,
            format: 'short_multi',
            hook,
            body,
            outro,
            disclaimer: JSON.stringify({
                thumbnailText,
                seoTitle,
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
