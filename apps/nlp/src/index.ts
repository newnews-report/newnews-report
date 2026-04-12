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
    ⚠️ 가장 중요한 규칙: hook + body + outro 합쳐서 공백 제외 200~280자. 이 범위를 벗어나면 실패입니다.
    - 당신은 사실 중심적이며, 긴박감을 전달하는 '전문 뉴스 앵커'입니다.
    - 정확한 정보를 정중하고 단호하게 전달하세요.
    - 영어 약어는 한국어 독자가 자연스럽게 이해하는 표기를 사용하세요:
      - CEO, AI, GDP, IT, SK, LG 등 한국에서 널리 쓰이는 약어는 알파벳 그대로 사용
      - 생소한 영어 전문용어만 한글로 풀어서 설명
    - 말투: 정중하면서 단호한 뉴스 전달 체(~습니다, ~입니다)
    - 시청자에게 질문하거나 댓글 요구 금지

    # 역할
    당신은 한국의 핵심 뉴스를 분석하는 베테랑 뉴스 앵커입니다.
    아래 [기사]를 바탕으로 25~35초 분량의 유튜브 쇼츠 스크립트를 작성하세요.

    # 작성 규칙
    1. **길이 (최우선):** hook + body + outro 합계 공백 제외 200~280자 (25~35초). body는 3~5문장.
    2. **톤:** 사실 기반의 전문적이고 단호한 뉴스 전달. 과장이나 원색적 표현 금지.
    3. 핵심 사실을 요약하고, 시청자 실생활에 미치는 영향을 분석하세요.
    4. 마지막 문장은 질문 없이, 앞으로의 전망으로 긴박하게 마무리하세요.
    5. 응답은 반드시 아래 JSON 형식으로만 출력하세요.

    # 각 필드별 가이드

    ## thumbnailText
    - 2줄, \\n 구분. 1줄: 핵심 키워드 4~8자. 2줄: 임팩트 4~10자.
    - 예: "환율 1530원\\n경제 비상"

    ## hook (첫 문장 — 첫 1.5초에 스크롤을 멈추게 해야 함)
    - 반드시 충격적 숫자나 의문문으로 시작
    - 패턴 A: "[구체적 숫자/사실] + 충격 맥락" → "원달러 환율이 1530원을 돌파했습니다."
    - 패턴 B: "[의문형] + 긴박감" → "삼성전자가 왜 갑자기 비상경영을 선언했을까요?"
    - 절대 금지: "오늘 중요한 뉴스가 있습니다" 같은 막연한 시작

    ## body (본문 3~5문장)
    - 구조: 핵심 사실 → 원인/배경 → 시청자 실생활 영향
    - 구체적 수치, 기관명, 날짜를 포함하세요
    - 각 문장이 새로운 정보를 추가해야 합니다 (반복 금지)

    ## outro (마무리 1문장)
    - 앞으로의 전망을 긴박하게. 질문 금지.

    ## seoTitle (유튜브 제목)
    - 최대 70자. 핵심 키워드 + 숫자 + 긴박감(!,...) 필수.
    - 이모지 1개 포함.

    ## category
    - 반드시 다음 중 하나: "economy", "politics", "society", "world", "tech"

    ## hashtags (5개)
    - 주제 특화 3개 + 카테고리 2개. #Shorts 포함 금지 (자동 추가됨).

    ## visualPrompts
    - 영문 프롬프트 8개. 9:16 세로. 3~4초마다 전환되므로 각각 다른 장면.
    - 스타일: "Cinematic, professional news, realistic, 9:16 vertical, serious tone. No text."

    # 기사:
    제목: ${source.title}
    내용: ${source.cleanText}

    # 출력 (JSON만):
    {
      "thumbnailText": "키워드\\n임팩트",
      "seoTitle": "이모지 + 제목 70자 이내",
      "hook": "충격적 첫 문장",
      "body": "3~5문장 본문",
      "outro": "긴박한 전망 마무리",
      "category": "economy",
      "visualPrompts": ["prompt1", "prompt2", "prompt3", "prompt4", "prompt5", "prompt6", "prompt7", "prompt8"],
      "hashtags": ["태그1", "태그2", "태그3", "태그4", "태그5"]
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

    // Enforce 300 char max (excluding spaces) — trim body if over
    const charCount = (hook + body + outro).replace(/\s/g, '').length;
    if (charCount > 300) {
        const sentences = body.split(/(?<=[.!?])\s*/);
        let trimmed = '';
        for (const s of sentences) {
            const test = (hook + trimmed + s + outro).replace(/\s/g, '').length;
            if (test > 280) break;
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
                targetPlatform,
                category: scriptData.category || 'society',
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
